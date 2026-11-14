#!/bin/sh
# Container entrypoint (Dockerfile CMD). Prepares the /data volume, then runs the server, wrapped by
# Litestream when a bucket is configured so the recipe store streams to object storage.
set -eu

DATA_DIR="${DATA_DIR:-/data}"
mkdir -p "$DATA_DIR/sketches/my" "$DATA_DIR/sketches/assets" "$DATA_DIR/prompts"
cp -R /app/sketches/assets-seed/. "$DATA_DIR/sketches/assets/"

cd /app
# Load Sentry before Express so request isolation and error capture wrap the app.
SERVER="node --import tsx --import ./server/instrument.ts server/index.ts"

if [ -n "${BUCKET_NAME:-}" ]; then
  exec litestream replicate -config /app/litestream.yml -exec "$SERVER"
fi

echo "start-fly: BUCKET_NAME not set, running without Litestream replication" >&2
exec $SERVER
