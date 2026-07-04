import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { authConfig } from './config';
import { loginSchema } from '@/lib/schemas';
import { verifyCredentials } from '@/modules/auth/auth.service';

/**
 * Full server-side Auth.js instance (FR-1). Extends the edge-safe base config
 * with the Credentials provider, which uses bcrypt + Prisma via the auth
 * domain service (AD-2).
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      authorize: async (credentials) => {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }
        const user = await verifyCredentials(
          parsed.data.email,
          parsed.data.password
        );
        if (!user) {
          return null;
        }
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          tokenVersion: user.tokenVersion,
        };
      },
    }),
  ],
});
