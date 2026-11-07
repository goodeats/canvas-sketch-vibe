import type { Config } from '@react-router/dev/config';

export default {
  appDirectory: 'app',
  // Server build exists so Express can host createRequestHandler and future resource routes
  // (PAT-108). Existing UI pages stay client-rendered via ClientOnly in app/root.tsx (PAT-107).
  ssr: true
} satisfies Config;
