# syntax=docker/dockerfile:1
FROM node:20-bookworm-slim AS build
WORKDIR /app

# openssl lets Prisma detect the right binaryTarget (debian-openssl-3.0.x)
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/server/package.json ./apps/server/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci --ignore-scripts

COPY packages/shared ./packages/shared
COPY apps/server ./apps/server
COPY apps/web ./apps/web
COPY tsconfig.base.json ./

RUN npm run build -w @flowly/shared
RUN npm run build -w @flowly/server
# DATABASE_URL нужен только для prisma generate; переменные Amvera/Compose доступны только в рантайме
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/flowly?schema=public" npm run db:generate -w @flowly/server
RUN npm run build -w @flowly/web

FROM node:20-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY apps/server/package.json ./apps/server/package.json
COPY packages/shared/package.json ./packages/shared/package.json

RUN npm ci --omit=dev --ignore-scripts -w @flowly/server -w @flowly/shared

COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/apps/server/dist ./apps/server/dist
COPY --from=build /app/apps/server/prisma ./apps/server/prisma
COPY --from=build /app/apps/server/scripts ./apps/server/scripts
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma ./node_modules/@prisma

RUN mkdir -p /app/uploads /app/certs

WORKDIR /app/apps/server
EXPOSE 3000
CMD ["sh", "scripts/start.sh"]
