import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

try {
  const users = await prisma.user.count();
  console.log(`[db-check] OK: connection works, User rows = ${users}`);
} catch (error) {
  const code = error?.code ? ` (${error.code})` : '';
  console.error('[db-check] FAILED' + code + ': ' + (error?.message ?? error));
  console.error('[db-check] Most likely the migrations were not applied to this database.');
  console.error('[db-check] Run: npx prisma migrate deploy --schema=./prisma/schema.prisma');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
