#!/bin/sh
set -eu

pnpm exec prisma migrate deploy --schema prisma/schema.postgresql.prisma

if [ "${RUN_SEED:-false}" = "true" ]; then
  pnpm exec tsx prisma/seed.ts
fi

exec node server.js
