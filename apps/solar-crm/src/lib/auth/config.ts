import type { NextAuthConfig } from 'next-auth';

/**
 * Edge-safe Auth.js config (FR-1). Contains no Node-only dependencies
 * (bcrypt, Prisma) so it can run inside Next.js middleware on the edge
 * runtime. The Credentials provider — which needs those — is added only in
 * the full server config (./index.ts).
 *
 * Per AD-11 the session token carries only the user id; the authoritative
 * role is re-read from the database on each request (see requireRole,
 * Story 1.4) and is deliberately NOT cached here.
 */
export const authConfig = {
  trustHost: true,
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  providers: [],
  callbacks: {
    /**
     * Route gate used by middleware. Unauthenticated users are redirected to
     * the login page; authenticated users hitting /login bounce to /dashboard.
     */
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const { pathname } = nextUrl;

      // Public routes reachable while logged out. /reset-password must be open
      // because a user completing a reset has just had their session killed.
      const isPublicAuthRoute =
        pathname === '/login' || pathname === '/reset-password';

      if (isPublicAuthRoute) {
        // A signed-in user has no reason to sit on /login; bounce to dashboard.
        // /reset-password stays reachable either way (token-scoped action).
        if (isLoggedIn && pathname === '/login') {
          return Response.redirect(new URL('/dashboard', nextUrl));
        }
        return true;
      }

      return isLoggedIn;
    },
    jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.tokenVersion = user.tokenVersion ?? 0;
      }
      return token;
    },
    session({ session, token }) {
      if (token.userId && session.user) {
        session.user.id = token.userId as string;
        session.user.tokenVersion = (token.tokenVersion as number) ?? 0;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
