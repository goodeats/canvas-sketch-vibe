/// <reference types="vitest/config" />
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { reactRouter } from '@react-router/dev/vite';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig, type Plugin } from 'vite';

const dirname = import.meta.dirname;
const isVitest = Boolean(process.env.VITEST);
const isStorybook = process.argv.some((arg) => arg.includes('storybook'));
const useReactRouterPlugin = !isVitest && !isStorybook;

/** Browser bundles cannot load `node:zlib`. Non-pixel generate never decodes a PNG. */
function browserPngStub(): Plugin {
  const stub = path.resolve(dirname, 'src/lib/browser-png-data-uri.ts');
  return {
    name: 'browser-png-stub',
    enforce: 'pre',
    resolveId(source, importer, options) {
      if (!importer || options?.ssr || this.environment?.name === 'ssr') return null;
      if (isVitest && !isStorybook) return null;
      const isPngModule =
        source.endsWith('/image/png-data-uri.js') ||
        source.endsWith('/image/png-data-uri.ts') ||
        source.endsWith('\\image\\png-data-uri.js') ||
        source.endsWith('/png-v1-4-0.js') ||
        source.endsWith('/png-v1-4-0.ts');
      if (!isPngModule) return null;
      if (!importer.includes(`${path.sep}triangle-core${path.sep}`)) return null;
      return stub;
    }
  };
}

const NATIVE_NODE_MODULES = ['@resvg/resvg-js', 'better-sqlite3', 'onnxruntime-node'] as const;

/**
 * Keep Node native addons out of the browser graph. Without this, Vite's dep
 * optimizer tries `@resvg/resvg-js-linux-x64-gnu` and logs UNLOADABLE_DEPENDENCY
 * (and can 504 on a fresh Linux install). SSR keeps the real packages.
 */
function nativeNodeModuleStub(): Plugin {
  const stub = path.resolve(dirname, 'src/lib/native-node-module-stub.ts');
  return {
    name: 'native-node-module-stub',
    enforce: 'pre',
    resolveId(source, _importer, options) {
      if (options?.ssr || this.environment?.name === 'ssr') return null;
      if (isVitest && !isStorybook) return null;
      const matched = NATIVE_NODE_MODULES.some((name) => source === name || source.startsWith(`${name}/`));
      if (!matched) return null;
      return stub;
    }
  };
}

function pwaPrecache(): Plugin {
  let fonts: string[] = [];
  return {
    name: 'pwa-precache',
    apply: 'build',
    generateBundle(_options, bundle) {
      if (this.environment?.name === 'ssr') return;
      fonts = Object.keys(bundle)
        .filter((file) => file.endsWith('.woff2') || file.endsWith('.woff'))
        .map((file) => `/${file}`);
      this.emitFile({
        type: 'asset',
        fileName: 'pwa-precache.json',
        source: JSON.stringify(fonts)
      });
    },
    closeBundle() {
      // Public files are copied before this hook, so the worker on disk is the original.
      if (fonts.length === 0) return;
      const file = path.resolve(dirname, 'build/client/sw.js');
      const text = readFileSync(file, 'utf8');
      if (text.includes('/* precache ')) return;
      writeFileSync(file, `${text}\n/* precache ${fonts.join(',')} */\n`);
    }
  };
}

export default defineConfig({
  plugins: [
    nativeNodeModuleStub(),
    browserPngStub(),
    tailwindcss(),
    pwaPrecache(),
    useReactRouterPlugin ? reactRouter() : react()
  ],
  resolve: {
    alias: {
      '@': path.resolve(dirname, './src'),
      '@app': path.resolve(dirname, './app'),
      '@features': path.resolve(dirname, './src/features'),
      '@shared': path.resolve(dirname, './shared')
    }
  },
  optimizeDeps: {
    // Native `.node` binaries cannot be prebundled for the browser (PAT-448).
    exclude: [...NATIVE_NODE_MODULES]
  },
  ssr: {
    // Combined-server SSR must not bundle the Node SDK; Express already inits it via instrument.ts.
    // Keep native addons external so SSR uses Node's require of the real packages.
    external: ['@sentry/node', ...NATIVE_NODE_MODULES]
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          // Auth/UI route tests import the production RR server build; build once before workers
          // (and never under VITEST — see server/test/ensure-react-router-build.ts).
          globalSetup: ['./server/test/ensure-react-router-build.ts'],
          include: [
            'src/**/*.test.{ts,tsx}',
            'shared/**/*.test.ts',
            'server/**/*.test.ts',
            'scripts/**/*.test.ts',
            'evals/agent-bench/subjects/**/*.test.ts'
          ]
        }
      },
      {
        extends: true,
        plugins: [
          storybookTest({
            configDir: path.join(dirname, '.storybook')
          })
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [
              {
                browser: 'chromium'
              }
            ]
          }
        }
      }
    ]
  }
});
