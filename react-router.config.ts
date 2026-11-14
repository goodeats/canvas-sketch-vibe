import type { Config } from '@react-router/dev/config';

export default {
  appDirectory: 'app',
  // Server build exists so Express can host createRequestHandler, UI loaders/actions, and
  // future resource routes (PAT-108). Auth pages stay on Express until PAT-109.
  ssr: true
} satisfies Config;
