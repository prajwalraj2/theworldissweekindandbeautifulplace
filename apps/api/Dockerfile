# API image.
#
# Build from the REPO ROOT — the lockfile and the Prisma schema both live
# outside apps/api, so apps/api alone is not a sufficient build context:
#
#   docker build -f apps/api/Dockerfile -t skb-api .
#
FROM node:22-bookworm-slim AS build
WORKDIR /repo

# OpenSSL must be present BEFORE `prisma generate`. Without it Prisma cannot detect
# the libssl version, silently falls back to the debian-openssl-1.1.x query engine,
# and the container then throws on its first database query. Bookworm is OpenSSL 3.x.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Lockfile + every workspace manifest first, so npm can resolve the workspace
# graph before any source is copied. Keeps this layer cached across code edits.
COPY package.json package-lock.json ./
COPY apps/api/package.json    apps/api/
COPY apps/worker/package.json apps/worker/
RUN npm ci

COPY apps/api ./apps/api
RUN npx prisma generate --schema=apps/api/prisma/schema.prisma
RUN npm run build -w api

# ---------------------------------------------------------------------------

FROM node:22-bookworm-slim AS runtime
# The Prisma query engine links against libssl at runtime, not just at generate time.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /repo
ENV NODE_ENV=production

COPY --from=build /repo/node_modules          ./node_modules
COPY --from=build /repo/package.json          ./
COPY --from=build /repo/apps/api/package.json ./apps/api/
COPY --from=build /repo/apps/api/dist         ./apps/api/dist
# prisma/ is kept in the image so `prisma migrate deploy` can be run from here.
COPY --from=build /repo/apps/api/prisma       ./apps/api/prisma

EXPOSE 3001
CMD ["node", "apps/api/dist/index.js"]
