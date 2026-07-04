import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { recordActivity } from '@/modules/activity/activity.service';

/**
 * Admin-initiated password reset (FR-1). Tokens are single-use and time-boxed;
 * only a SHA-256 hash of the token is stored. Issuing a reset immediately
 * invalidates every existing session for the target user (tokenVersion bump).
 */

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const BCRYPT_ROUNDS = 12;

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export interface ResetTicket {
  /** Raw token to hand to the user (stand-in for an emailed link). */
  rawToken: string;
  expiresAt: Date;
}

/**
 * Begin a reset for the given email. Returns a {@link ResetTicket} when the
 * email maps to an active account, otherwise null. Callers MUST NOT surface
 * the difference to the requester — the user-facing response is identical
 * either way, preventing account enumeration (FR-1).
 */
export async function initiatePasswordReset(
  email: string,
  actorId?: string
): Promise<ResetTicket | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user || !user.isActive || user.archivedAt !== null) {
    return null;
  }

  const rawToken = randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);

  await prisma.$transaction(async (tx) => {
    // Invalidate any outstanding tokens for this user so only the newest works.
    await tx.passwordResetToken.deleteMany({
      where: { userId: user.id, usedAt: null },
    });

    await tx.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });

    // Bump tokenVersion: every session issued before now is invalidated on the
    // user's next request (AD-11).
    await tx.user.update({
      where: { id: user.id },
      data: { tokenVersion: { increment: 1 } },
    });

    await recordActivity(tx, {
      actorId,
      action: 'password_reset_initiated',
      entityType: 'User',
      entityId: user.id,
    });
  });

  return { rawToken, expiresAt };
}

export type ResetError = 'invalid' | 'expired' | 'used';

export interface CompleteResult {
  ok: boolean;
  error?: ResetError;
}

/**
 * Complete a reset: verify the token is known, unexpired, and unused, then set
 * the new password. On success the token is consumed and tokenVersion is
 * bumped again so any session opened between issue and completion is also
 * killed.
 */
export async function completePasswordReset(
  rawToken: string,
  newPassword: string
): Promise<CompleteResult> {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
  });

  if (!record) {
    return { ok: false, error: 'invalid' };
  }
  if (record.usedAt !== null) {
    return { ok: false, error: 'used' };
  }
  if (record.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: 'expired' };
  }

  const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: record.userId },
      data: {
        hashedPassword,
        tokenVersion: { increment: 1 },
      },
    });

    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });

    await recordActivity(tx, {
      actorId: record.userId,
      action: 'password_reset_completed',
      entityType: 'User',
      entityId: record.userId,
    });
  });

  return { ok: true };
}
