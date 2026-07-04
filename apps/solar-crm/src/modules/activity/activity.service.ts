/**
 * Activity service (AD-9).
 *
 * Domain services are the only database callers (AD-2). This one records an
 * audit entry and MUST run inside the same transaction as the mutation it
 * describes, so the log and the change commit or roll back together. Later
 * stories call `recordActivity(tx, ...)` from within their own transactions.
 */
import type { Prisma, PrismaClient } from '@prisma/client';

/** Prisma client or an interactive-transaction client. */
type Db = PrismaClient | Prisma.TransactionClient;

export interface ActivityInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  detail?: Prisma.InputJsonValue;
}

export function recordActivity(tx: Db, input: ActivityInput) {
  return tx.activityLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      detail: input.detail,
    },
  });
}

export interface ActivityEntry {
  id: string;
  action: string;
  actorId: string | null;
  /** Resolved actor name/email; null when the entry has no actor (system). */
  actorName: string | null;
  detail: Prisma.JsonValue | null;
  createdAt: Date;
}

/**
 * Reverse-chronological audit trail for one entity (FR-6). The `actorId -> User`
 * relation is not modelled yet (AD-9 note), so actor names are resolved with a
 * single batched lookup here rather than a join. `limit` caps the returned rows.
 */
export async function listActivityForEntity(
  db: Db,
  entityType: string,
  entityId: string,
  limit = 100,
): Promise<ActivityEntry[]> {
  const rows = await db.activityLog.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  const actorIds = [...new Set(rows.map((r) => r.actorId).filter((v): v is string => !!v))];
  const actors = actorIds.length
    ? await db.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const nameById = new Map(actors.map((a) => [a.id, a.name ?? a.email]));

  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    actorId: r.actorId,
    actorName: r.actorId ? (nameById.get(r.actorId) ?? null) : null,
    detail: r.detail,
    createdAt: r.createdAt,
  }));
}
