import { describe, expect, it } from 'vitest';
import { RELEASED_ENGINE_VERSIONS as BROWSER_SAFE_VERSIONS } from '../src/engine-info.js';
import { RELEASED_ENGINE_VERSIONS } from '../src/index.js';

describe('browser-safe engine info', () => {
  it('lists exactly the released engines from the dispatcher', () => {
    expect([...BROWSER_SAFE_VERSIONS]).toEqual(RELEASED_ENGINE_VERSIONS);
  });
});
