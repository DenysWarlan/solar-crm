import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';

/**
 * Auth domain service (AD-2). UI and Server Actions never touch Prisma
 * directly; credential verification lives here.
 */

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  tokenVersion: number;
}

// A precomputed bcrypt hash of a throwaway value. When no matching user is
// found we still run a bcrypt comparison against this so the response time for
// "unknown email" matches "wrong password" — closing the user-enumeration
// timing side channel (FR-1).
const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO.iaxNcfkZ8Wj0/1qJ8h1p1x0Iu2u1sK';

/**
 * Verify email/password. Returns the user on success, or null for any failure
 * (unknown email, wrong password, archived, or deactivated account). The
 * caller cannot distinguish these cases — no user enumeration (FR-1).
 */
export async function verifyCredentials(
  email: string,
  password: string
): Promise<AuthenticatedUser | null> {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  // Always run a bcrypt comparison to equalize timing regardless of whether
  // the user exists. Discard the result when there is no active user.
  const hashToCompare = user?.hashedPassword ?? DUMMY_HASH;
  const passwordMatches = await bcrypt.compare(password, hashToCompare);

  if (!user || !user.isActive || user.archivedAt !== null) {
    return null;
  }

  if (!passwordMatches) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    tokenVersion: user.tokenVersion,
  };
}
