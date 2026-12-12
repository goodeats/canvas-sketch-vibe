import { describe, expect, it } from 'vitest';
import { RELEASED_ENGINE_VERSIONS as BROWSER_SAFE_VERSIONS, ENGINE_RELEASES } from '../src/engine-info.js';
import { ENGINE_FEATURE_GATES, RELEASED_ENGINE_VERSIONS } from '../src/index.js';

describe('browser-safe engine info', () => {
  it('lists exactly the released engines from the dispatcher', () => {
    expect([...BROWSER_SAFE_VERSIONS]).toEqual(RELEASED_ENGINE_VERSIONS);
  });

  it('has a completed title, summary, and calendar date for each engine', () => {
    for (const release of ENGINE_RELEASES) {
      expect(release.title.trim()).not.toMatch(/^(?:TODO|)$/i);
      expect(release.summary.trim()).not.toMatch(
        /^(?:TODO|Describe this engine release before merging\.|)$/i
      );
      expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(release.date).toISOString().slice(0, 10)).toBe(release.date);
    }
  });

  it('records the release that introduced each generation policy', () => {
    for (const gate of ENGINE_FEATURE_GATES) {
      expect(ENGINE_RELEASES.find((release) => release.gates.some((id) => id === gate.id))?.version).toBe(
        gate.minimum
      );
    }
  });
});
