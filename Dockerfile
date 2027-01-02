# syntax=docker/dockerfile:1
# One image for staging and production on Fly.io (fly.toml / fly.staging.toml). Data lives on the volume mounted at /data.
# Layering (T-46): deps → build / prod-deps → runtime copies node_modules separately from app code so
# a one-line edit in app/src/server does not re-ship or invalidate the pruned dependency layer.

ARG NODE_VERSION=24
FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json .npmrc ./
COPY packages/triangle-core/package.json packages/triangle-core/
COPY packages/triangle-mcp/package.json packages/triangle-mcp/
COPY scripts/patch-radix-ui-exports.ts scripts/
# Full install for the build stage (Vite, React Router, types). Runtime prunes most of this (see prod-deps).
# As root, npm runs install scripts that `allowScripts` blocks elsewhere (better-sqlite3's node-gyp
# fallback); skip them so the image matches CI and native modules load their bundled prebuilds.
# .npmrc sets onnxruntime-node-install=skip so the CPU package does not try to fetch CUDA binaries.
RUN --mount=type=cache,target=/root/.npm \
  npm ci --ignore-scripts && npm run postinstall

FROM deps AS build
# Vite inlines VITE_* at `npm run build`. Pass these as --build-arg from deploy.yml
# (GitHub Actions secrets). Accept POSTHOG_API_KEY as an alias for the project token
# (already set on Fly). Host defaults to US Cloud. Do not bake
# VITE_PUBLIC_POSTHOG_ENVIRONMENT — the client derives `environment` from hostname.
ARG VITE_PUBLIC_POSTHOG_PROJECT_TOKEN
ARG POSTHOG_API_KEY
ARG VITE_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
COPY . .
# react-router build → build/client (assets) + build/server (request handler)
# In-app docs/guides Markdown + guide PNGs are imported here (docs/web, docs/guides); keep them in context.
# Coalesce token aliases into the Vite public name before the client bundle is built.
RUN TOKEN="${VITE_PUBLIC_POSTHOG_PROJECT_TOKEN:-$POSTHOG_API_KEY}"; \
  HOST="${VITE_PUBLIC_POSTHOG_HOST:-https://us.i.posthog.com}"; \
  export VITE_PUBLIC_POSTHOG_PROJECT_TOKEN="$TOKEN" \
    VITE_PUBLIC_POSTHOG_HOST="$HOST" \
    POSTHOG_API_KEY="${POSTHOG_API_KEY:-$TOKEN}"; \
  npm run build
# Prefetch U²-NetP weights into the image (checksum-pinned; see models/README.md). Avoids first-request download on Fly.
RUN node --import tsx ./scripts/prefetch-u2netp-model.ts

# Drop Playwright, Storybook, Vitest, Biome, Vite, etc. Keep tsx so Express / MCP / CLI run TypeScript (T-02).
FROM deps AS prod-deps
RUN npm prune --omit=dev \
  && TSX_VERSION="$(node -p "require('./package-lock.json').packages['node_modules/tsx'].version")" \
  && npm install --no-save --ignore-scripts "tsx@${TSX_VERSION}" \
  && npm cache clean --force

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

# Dependency layer: invalidated by lockfile / package.json changes, not by app edits.
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/package.json /app/package-lock.json ./
COPY --from=prod-deps /app/packages/triangle-core/package.json ./packages/triangle-core/
COPY --from=prod-deps /app/packages/triangle-mcp/package.json ./packages/triangle-mcp/

# App + engine runtime. UI is only build/{client,server}; Express/MCP/CLI still need .ts sources (tsx).
COPY --from=build /app/build ./build
COPY --from=build /app/server ./server
COPY --from=build /app/shared ./shared
COPY --from=build /app/packages/triangle-core/src ./packages/triangle-core/src
COPY --from=build /app/packages/triangle-core/migrations ./packages/triangle-core/migrations
COPY --from=build /app/packages/triangle-core/fixtures/recipes ./packages/triangle-core/fixtures/recipes
COPY --from=build /app/packages/triangle-mcp/src ./packages/triangle-mcp/src
COPY --from=build /app/registry/r ./registry/r
COPY --from=build /app/sketches/examples ./sketches/examples
COPY --from=build /app/sketches/assets ./sketches/assets
COPY --from=build /app/scripts/start-fly.sh ./scripts/start-fly.sh
COPY --from=build /app/litestream.yml ./litestream.yml
COPY --from=build /app/models/u2netp.onnx ./models/u2netp.onnx
COPY --from=build /app/models/README.md ./models/README.md
COPY --from=prod-deps /app/.npmrc ./.npmrc

# Writable legacy-editor paths point at the volume; committed example assets are re-seeded on boot.
RUN mv sketches/assets sketches/assets-seed \
  && ln -s /data/sketches/assets sketches/assets \
  && ln -s /data/sketches/my sketches/my \
  && ln -s /data/prompts prompts

ARG COMMIT_SHA=unknown
# PostHog vars for server OTEL lifecycle logs (server/instrument.ts). Prefer Fly
# secret POSTHOG_API_KEY at runtime; VITE_PUBLIC_* from build-args is the fallback.
ARG VITE_PUBLIC_POSTHOG_PROJECT_TOKEN
ARG POSTHOG_API_KEY
ARG VITE_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
ENV NODE_ENV=production \
  PORT=8080 \
  DATA_DIR=/data \
  ART_DB_PATH=/data/art.sqlite \
  U2NETP_MODEL_PATH=/app/models/u2netp.onnx \
  COMMIT_SHA=${COMMIT_SHA} \
  VITE_PUBLIC_POSTHOG_PROJECT_TOKEN=${VITE_PUBLIC_POSTHOG_PROJECT_TOKEN} \
  POSTHOG_API_KEY=${POSTHOG_API_KEY} \
  VITE_PUBLIC_POSTHOG_HOST=${VITE_PUBLIC_POSTHOG_HOST}

EXPOSE 8080
CMD ["/app/scripts/start-fly.sh"]
