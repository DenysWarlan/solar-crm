/**
 * User & role administration service (FR-26, AD-11). The only database caller
 * for user management (AD-2). Owns three safety-critical invariants:
 *
 *  1. Email is unique and stored normalized (lower-cased, trimmed).
 *  2. The system can never lose its last active Admin — a role change away from
 *     Admin, or a deactivation, of the sole remaining active Admin is refused.
 *  3. That last-Admin check is taken under a row lock over the active-Admin set
 *     inside the mutating transaction, so two concurrent removals cannot each
 *     observe "there's still another Admin" and both commit to zero (AD-11).
 *
 * Role changes and deactivations take effect on the target's *next* request,
 * because `getCurrentUser` re-reads role/active-state from the row every time
 * (AD-11) — nothing here needs to touch live sessions.
 */
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { recordActivity } from '@/modules/activity/activity.service';
import {
  USER_ROLES,
  userCreateSchema,
  userRoleSchema,
  type UserCreateInput,
  type UserRoleValue,
} from '@/lib/schemas';

export class UsersError extends Error {}

const BCRYPT_ROUNDS = 12;

/** Message shown inline and used to disable the control until a 2nd Admin exists. */
export const LAST_ADMIN_MESSAGE = "You can't remove the last Admin account.";

export interface UserSummary {
  id: string;
  email: string;
  name: string | null;
  role: UserRoleValue;
  isActive: boolean;
  createdAt: Date;
}

function toSummary(u: {
  id: string;
  email: string;
  name: string | null;
  role: string;
  isActive: boolean;
  createdAt: Date;
}): UserSummary {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role as UserRoleValue,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

/** All non-archived users, Admins first, then by creation (FR-26). */
export async function listUsers(): Promise<UserSummary[]> {
  const rows = await prisma.user.findMany({
    where: { archivedAt: null },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
  });
  return rows.map(toSummary);
}

/** Count of active, non-archived Admins — drives the UI's disable-control state. */
export async function activeAdminCount(): Promise<number> {
  return prisma.user.count({
    where: { role: 'Admin', isActive: true, archivedAt: null },
  });
}

/**
 * Lock the active-Admin set for the duration of the transaction and return their
 * ids. Ordered by id so concurrent callers acquire the locks in the same order
 * (deadlock-safe). The lock is what makes the last-Admin guard race-proof.
 */
async function lockActiveAdminIds(tx: Prisma.TransactionClient): Promise<string[]> {
  const rows = await tx.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM "User" WHERE role = 'Admin' AND "isActive" = true AND "archivedAt" IS NULL ORDER BY id FOR UPDATE`,
  );
  return rows.map((r) => r.id);
}

/** Create a user with an initial password (FR-26). Email must be unique. */
export async function createUser(
  input: UserCreateInput,
  actorId?: string | null,
): Promise<UserSummary> {
  const parsed = userCreateSchema.safeParse(input);
  if (!parsed.success) {
    throw new UsersError(parsed.error.issues[0]?.message ?? 'Invalid user details.');
  }
  const { email, name, role, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new UsersError('A user with that email already exists.');

  const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    return await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { email, name: name ?? null, role, hashedPassword, isActive: true },
        select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
      });
      await recordActivity(tx, {
        actorId,
        action: 'user.create',
        entityType: 'User',
        entityId: created.id,
        detail: { email, role },
      });
      return toSummary(created);
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new UsersError('A user with that email already exists.');
    }
    throw err;
  }
}

/**
 * Change a user's role (FR-26). Refuses to remove the last active Admin. The
 * active-Admin set is locked before the decision so a concurrent removal can't
 * slip through.
 */
export async function updateUserRole(
  userId: string,
  role: UserRoleValue,
  actorId?: string | null,
): Promise<UserSummary> {
  if (!userRoleSchema.safeParse(role).success) {
    throw new UsersError('Choose a valid role.');
  }
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: userId } });
    if (!target || target.archivedAt !== null) throw new UsersError('User not found.');
    if (target.role === role) return toSummary(target);

    if (role !== 'Admin') {
      const adminIds = await lockActiveAdminIds(tx);
      if (target.role === 'Admin' && target.isActive && adminIds.length <= 1 && adminIds.includes(userId)) {
        throw new UsersError(LAST_ADMIN_MESSAGE);
      }
    }

    const updated = await tx.user.update({
      where: { id: userId },
      data: { role },
      select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
    });
    await recordActivity(tx, {
      actorId,
      action: 'user.role_change',
      entityType: 'User',
      entityId: userId,
      detail: { from: target.role, to: role },
    });
    return toSummary(updated);
  });
}

/**
 * Activate or deactivate a user (FR-26). Deactivating takes effect on the
 * target's next request. Refuses to deactivate the last active Admin, checked
 * under the same active-Admin row lock.
 */
export async function setUserActive(
  userId: string,
  isActive: boolean,
  actorId?: string | null,
): Promise<UserSummary> {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: userId } });
    if (!target || target.archivedAt !== null) throw new UsersError('User not found.');
    if (target.isActive === isActive) return toSummary(target);

    if (!isActive) {
      const adminIds = await lockActiveAdminIds(tx);
      if (target.role === 'Admin' && adminIds.length <= 1 && adminIds.includes(userId)) {
        throw new UsersError(LAST_ADMIN_MESSAGE);
      }
    }

    const updated = await tx.user.update({
      where: { id: userId },
      data: { isActive },
      select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
    });
    await recordActivity(tx, {
      actorId,
      action: isActive ? 'user.activate' : 'user.deactivate',
      entityType: 'User',
      entityId: userId,
    });
    return toSummary(updated);
  });
}

export const ROLE_VALUES = USER_ROLES;
