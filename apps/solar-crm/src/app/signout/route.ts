import { NextResponse, type NextRequest } from 'next/server';
import { signOut } from '@/lib/auth';

/**
 * Force sign-out route (AD-11 defense in depth). Reached when a still-valid JWT
 * belongs to a user who is no longer authoritative — deactivated, archived, or
 * whose tokenVersion was bumped (password reset / forced logout). The middleware
 * cannot see those DB facts on the edge, so it keeps treating the token as
 * logged-in and bounces the user off /login, producing a redirect loop. This
 * GET handler clears the session cookie server-side, after which /login is
 * reachable again.
 */
export async function GET(request: NextRequest) {
  await signOut({ redirect: false });
  return NextResponse.redirect(new URL('/login', request.url));
}
