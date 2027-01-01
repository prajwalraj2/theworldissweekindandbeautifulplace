# Worker image — FFmpeg is a hard dependency and is baked in.
#
# Build from the REPO ROOT. Two reasons, both fatal otherwise:
#   1. apps/worker has NO package-lock.json — the only one covering apps/* is at the root.
#   2. apps/worker has NO Prisma schema of its own; its @prisma/client is generated
#      from apps/api's schema. See docs/planning/LAST_STAGE_HOSTING_WORK.md step 2.
#
#   docker build -f apps/worker/Dockerfile -t skb-worker .
#
FROM node:22-bookworm-slim AS build
WORKDIR /repo

# OpenSSL must be present BEFORE `prisma generate`. Without it Prisma cannot detect
# the libssl version, silently falls back to the debian-openssl-1.1.x query engine,
# and the container then throws on its first database query. Bookworm is OpenSSL 3.x.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY apps/api/package.json    apps/api/
COPY apps/worker/package.json apps/worker/
RUN npm ci

# The worker has no schema of its own — generate the client from the API's.
# Without this the container starts fine and then throws on the first database call.
COPY apps/api/prisma ./apps/api/prisma
RUN npx prisma generate --schema=apps/api/prisma/schema.prisma

COPY apps/worker ./apps/worker
RUN npm run build -w worker

# ---------------------------------------------------------------------------

FROM node:22-bookworm-slim AS runtime
# ffmpeg: the transcode pipeline's hard dependency.
# openssl: the Prisma query engine links against libssl at runtime.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /repo
ENV NODE_ENV=production

COPY --from=build /repo/node_modules             ./node_modules
COPY --from=build /repo/package.json             ./
COPY --from=build /repo/apps/worker/package.json ./apps/worker/
COPY --from=build /repo/apps/worker/dist         ./apps/worker/dist

EXPOSE 3002
CMD ["node", "apps/worker/dist/index.js"]
