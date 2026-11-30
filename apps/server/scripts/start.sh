#!/bin/sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "============================================================"
  echo "ERROR: DATABASE_URL is not set in the container environment."
  echo ""
  echo "Where to fix:"
  echo "  Amvera -> your APPLICATION project -> Variables"
  echo "  (not the PostgreSQL project, not amvera.yml)"
  echo ""
  echo "Expected value format:"
  echo "  postgresql://USER:PASSWORD@cnpg-DB_PROJECT-rw:5432/DB_NAME?schema=public"
  echo ""
  echo "After adding/changing variables, restart the container."
  echo "============================================================"
  exit 1
fi

echo "Running Prisma migrations..."
npx prisma migrate deploy --schema=./prisma/schema.prisma

echo "Starting Flowly server..."
exec node dist/index.js
