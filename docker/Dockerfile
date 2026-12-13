# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
# python3/make/g++ build the argon2 native module on Alpine (musl).
RUN apk add --no-cache libc6-compat python3 make g++
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    CI=true
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo

# Install from the lockfile first so later source edits reuse this layer.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/game-server/package.json apps/game-server/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/arcade-sdk/package.json packages/arcade-sdk/package.json
RUN pnpm install --frozen-lockfile

COPY . .
# zip is used to pack first-party games into the image.
RUN apk add --no-cache zip \
  && sh scripts/pack-first-party-games.sh /repo/games/dist \
  && pnpm build

FROM build AS deploy-app
# deploy reinstalls production deps and drops a generated Prisma Client.
# Generate again here so the runtime image has the client for Alpine (musl).
# deploy already includes workspace deps (shared + arcade-sdk with dist).
RUN pnpm --filter @arcadehub/api deploy --prod /out \
  && cp -a /repo/apps/api/assets /out/assets \
  && cd /out \
  && ./node_modules/.bin/prisma generate --schema=./prisma/schema.prisma

FROM build AS deploy-game-server
RUN pnpm --filter @arcadehub/game-server deploy --prod /out

FROM node:22-alpine AS app
# openssl is required by the Prisma query engine on Alpine.
RUN apk add --no-cache su-exec tini openssl \
  && addgroup -g 1001 -S arcade \
  && adduser -S -u 1001 -G arcade arcade
WORKDIR /app
COPY --from=deploy-app /out /app
COPY --from=build /repo/apps/web/dist /app/web
COPY --from=build /repo/games/dist /app/first-party
COPY docker/app-entrypoint.sh /entrypoint.sh
RUN chmod 755 /entrypoint.sh \
  && chown -R arcade:arcade /app
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    WEB_ROOT=/app/web \
    FIRST_PARTY_DIR=/app/first-party
EXPOSE 3000
# Starts as root so it can fix volume ownership, then drops to the arcade user.
ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]

FROM node:22-alpine AS game-server
RUN apk add --no-cache su-exec tini \
  && addgroup -g 1001 -S arcade \
  && adduser -S -u 1001 -G arcade arcade
WORKDIR /app
COPY --from=deploy-game-server /out /app
COPY docker/game-server-entrypoint.sh /entrypoint.sh
RUN chmod 755 /entrypoint.sh
ENV NODE_ENV=production \
    PORT=2567 \
    SECRETS_DIR=/data/secrets
EXPOSE 2567
ENTRYPOINT ["/sbin/tini", "--", "/entrypoint.sh"]
