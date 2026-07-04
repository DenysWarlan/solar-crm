import type { DefaultSession } from 'next-auth';

// Augment Auth.js types so the identifiers we thread through the JWT are typed
// end-to-end (config.ts jwt/session callbacks). Note: role is deliberately
// absent — it is re-read from the DB per request, never cached (AD-11).
declare module 'next-auth' {
  interface User {
    tokenVersion?: number;
  }

  interface Session {
    user: {
      id: string;
      tokenVersion: number;
    } & DefaultSession['user'];
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    userId?: string;
    tokenVersion?: number;
  }
}
