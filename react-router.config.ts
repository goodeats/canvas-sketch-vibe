import type { Config } from '@react-router/dev/config';

export default {
  appDirectory: 'app',
  // Server build exists so Express can host createRequestHandler, UI loaders/actions,
  // auth routes under `_auth`, and resource routes.
  ssr: true
  // allowedActionOrigins is set at runtime from APP_ORIGIN in server/load-context.ts
  // so spoofed Host headers do not block same-origin form POSTs (origin-guard still applies).
} satisfies Config;
