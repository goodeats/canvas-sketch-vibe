/**
 * Browser-safe engine metadata: version strings only, no engine implementations or PNG
 * decoding. Client code that only needs to gate UI on a version imports this subpath
 * instead of the package root.
 *
 * Keep `RELEASED_ENGINE_VERSIONS` in step with `releasedEngines` in `engines.ts`;
 * `test/engine-info.test.ts` fails when the two drift.
 */
export const RELEASED_ENGINE_VERSIONS = [
  '1.0.0',
  '1.1.0',
  '1.2.0',
  '1.3.0',
  '1.4.0',
  '1.5.0',
  '1.6.0',
  '1.7.0',
  '2.0.0',
  '2.1.0',
  '2.2.0',
  '2.3.0',
  '2.4.0',
  '2.5.0',
  '2.6.0',
  '2.7.0',
  '2.8.0',
  '2.9.0',
  '2.10.0'
] as const;

export type ReleasedEngineVersion = (typeof RELEASED_ENGINE_VERSIONS)[number];

export { ENGINE_VERSION } from './version.js';
