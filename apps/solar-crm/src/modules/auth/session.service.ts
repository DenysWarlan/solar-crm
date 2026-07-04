import { cache } from 'react';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db';
import type { Role } from '@/lib/rbac';

/**
 * The authenticated user for the current request, re-read from the database
 * every call (AD-11). Nothing about the user — role, active state — is trusted
 * from the session token; the token only identifies *who* is asking.
 */
export interface CurrentUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
}

/**
 * Resolve and re-validate the current user (AD-11). Returns null — meaning the
 * caller must treat the request as unauthenticated — when:
 *   - there is no session,
 *   - the account no longer exists, is deactivated, or is archived, or
 *   - the session's tokenVersion is stale (e.g. a password reset invalidated
 *     every session issued before it).
 *
 * Because this runs on every protected request, deactivation and role changes
 * take effect on the user's very next action.
 */
export const getCurrentUser = cache(async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return null;
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive || user.archivedAt !== null) {
    return null;
  }

  // Session-generation check: a token minted before the current tokenVersion
  // (e.g. before a password reset) is rejected — invalidating all prior
  // sessions at once.
  if (session.user.tokenVersion !== user.tokenVersion) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
});
