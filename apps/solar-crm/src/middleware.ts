import NextAuth from 'next-auth';
import { authConfig } from '@/lib/auth/config';

// Middleware runs the edge-safe config only; the authorized() callback in
// authConfig gates every matched route (FR-1, NFR-3). Auth.js handles the
// redirect to /login for unauthenticated requests.
const { auth } = NextAuth(authConfig);

export default auth;

export const config = {
  // Protect everything except Next internals, the auth API, and static assets.
  matcher: ['/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.).*)'],
};
