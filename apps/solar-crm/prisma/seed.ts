import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Bootstrap Admin (FR-26): idempotent seed. Credentials come from env so a
// real password is never committed; sensible dev defaults otherwise.
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@solar-crm.local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';
const ADMIN_NAME = process.env.SEED_ADMIN_NAME ?? 'System Admin';

async function main() {
  const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 12);

  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {},
    create: {
      email: ADMIN_EMAIL,
      name: ADMIN_NAME,
      hashedPassword,
      role: UserRole.Admin,
      isActive: true,
    },
  });

  console.log(`Seeded bootstrap Admin: ${admin.email}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
