# syntax=docker/dockerfile:1
# One image for staging and production on Fly.io (fly.toml). Data lives on the volume mounted at /data.

ARG NODE_VERSION=24
FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/triangle-core/package.json packages/triangle-core/
COPY packages/triangle-mcp/package.json packages/triangle-mcp/
COPY scripts/patch-radix-ui-exports.mjs scripts/
# Dev dependencies stay: the server and the triangle CLI run TypeScript through tsx (T-02).
# As root, npm runs install scripts that `allowScripts` blocks elsewhere (better-sqlite3's node-gyp
# fallback); skip them so the image matches CI and native modules load their bundled prebuilds.
RUN npm ci --ignore-scripts && npm run postinstall

FROM deps AS build
COPY . .
# react-router build → build/client (assets) + build/server (request handler)
RUN npm run build

FROM base AS runtime
ARG LITESTREAM_VERSION=0.5.17
ARG TARGETARCH
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl sqlite3 \
  && case "${TARGETARCH:-amd64}" in amd64) LS_ARCH=x86_64 ;; arm64) LS_ARCH=arm64 ;; *) echo "unsupported arch ${TARGETARCH}" && exit 1 ;; esac \
  && curl -fsSL -o /tmp/litestream.deb \
    "https://github.com/benbjohnson/litestream/releases/download/v${LITESTREAM_VERSION}/litestream-${LITESTREAM_VERSION}-linux-${LS_ARCH}.deb" \
  && dpkg -i /tmp/litestream.deb \
  && rm /tmp/litestream.deb \
  && apt-get purge -y curl && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*

COPY --from=build /app /app

# Writable legacy-editor paths point at the volume; committed example assets are re-seeded on boot.
RUN mv sketches/assets sketches/assets-seed \
  && ln -s /data/sketches/assets sketches/assets \
  && ln -s /data/sketches/my sketches/my \
  && ln -s /data/prompts prompts

ARG COMMIT_SHA=unknown
ENV NODE_ENV=production \
  PORT=8080 \
  DATA_DIR=/data \
  ART_DB_PATH=/data/art.sqlite \
  COMMIT_SHA=${COMMIT_SHA}

EXPOSE 8080
CMD ["/app/scripts/start-fly.sh"]
