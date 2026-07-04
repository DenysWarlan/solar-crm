/**
 * Prisma client singleton — the single database entry point (AD-2).
 *
 * Only domain services in `src/modules/<domain>` may import this module; the
 * app/UI layer is blocked from it by the ESLint boundary rule. A singleton
 * avoids exhausting connections during Next.js dev hot-reloads.
 */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
