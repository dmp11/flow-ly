#!/bin/sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "============================================================"
  echo "ERROR: DATABASE_URL is not set in the container environment."
  echo ""
  echo "Where to fix:"
  echo "  Amvera -> your APPLICATION project -> Variables (stage: Run)"
  echo "  (not the PostgreSQL project, not amvera.yml)"
  echo ""
  echo "Expected value format:"
  echo "  postgresql://USER:PASSWORD@cnpg-DB_PROJECT-rw:5432/DB_NAME?schema=public"
  echo ""
  echo "After adding/changing variables, restart the container."
  echo "============================================================"
  exit 1
fi

# Print DB address with masked password, so the log shows the real target host
echo "[start] DATABASE_URL: $(printf '%s' "$DATABASE_URL" | sed -E 's#(://[^:/]+:)[^@]*@#\1***@#')"
echo "[start] migrations in image: $(ls prisma/migrations 2>/dev/null | grep -v migration_lock.toml | tr '\n' ' ')"

attempt=1
while :; do
  echo "[start] prisma migrate deploy (attempt ${attempt})..."
  if npx prisma migrate deploy --schema=./prisma/schema.prisma; then
    break
  fi
  if [ "$attempt" -ge 5 ]; then
    echo "[start] ERROR: migrations failed after ${attempt} attempts."
    exit 1
  fi
  attempt=$((attempt + 1))
  sleep 5
done

echo "[start] prisma migrate status:"
npx prisma migrate status --schema=./prisma/schema.prisma || true

echo "[start] checking database schema..."
node scripts/check-db.mjs || {
  echo "[start] WARNING: database schema check failed (see above)."
  echo "[start] The app will start, but API requests will return 503 until migrations are applied."
}

echo "[start] starting Flowly server..."
exec node dist/index.js
