import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

let failed = false;

try {
  const users = await prisma.user.count();
  console.log(`[db-check] OK: connection works, User rows = ${users}`);
} catch (error) {
  failed = true;
  const code = error?.code ? ` (${error.code})` : '';
  const message = String(error?.message ?? error);
  const brief = message.split('\n').slice(0, 3).join(' | ');
  console.error(`[db-check] FAILED${code}: ${brief}`);

  if (message.includes('could not locate the Query Engine')) {
    console.error('[db-check] Prisma engine mismatch: binaryTargets in prisma/schema.prisma and openssl in the image do not match.');
  } else if (message.includes('P2021') || message.includes('does not exist')) {
    console.error('[db-check] Schema missing: run npx prisma migrate deploy --schema=./prisma/schema.prisma');
  } else {
    console.error('[db-check] Check DATABASE_URL, credentials and that the database is in the same region.');
  }
}

try {
  await prisma.$disconnect();
} catch {
  /* ignore disconnect errors after a failed engine load */
}

process.exit(failed ? 1 : 0);
