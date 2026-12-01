import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RELEASED_ENGINE_VERSIONS } from '@canvas-sketch-vibe/triangle-core/engine-info';
import { describe, expect, it } from 'vitest';
import { IN_APP_DOCS } from './in-app-docs';

describe('releases doc', () => {
  const source = IN_APP_DOCS.releases.source;
  const onDisk = readFileSync(join(process.cwd(), 'docs/web/releases.md'), 'utf8');

  it('is allowlisted and matches the committed Markdown file', () => {
    expect(IN_APP_DOCS.releases.title).toBe('Releases');
    expect(source).toBe(onDisk);
  });

  it('keeps production and engine sections separate', () => {
    expect(source).toContain('## Production releases');
    expect(source).toContain('## Engine and library');
    const prodIndex = source.indexOf('## Production releases');
    const engineIndex = source.indexOf('## Engine and library');
    expect(prodIndex).toBeGreaterThan(-1);
    expect(engineIndex).toBeGreaterThan(prodIndex);
  });

  it('lists every released engine version newest-first in the engine section', () => {
    const engineSection = source.slice(source.indexOf('## Engine and library'));
    const headings = [...engineSection.matchAll(/^### (\d+\.\d+\.\d+) —/gm)].map((match) => match[1]);
    expect(headings).toEqual([...RELEASED_ENGINE_VERSIONS].reverse());
  });

  it('includes production release markers without operator secrets', () => {
    expect(source).toMatch(/Release #196/);
    expect(source).toMatch(/Release #59/);
    expect(source).not.toMatch(/sk-[A-Za-z0-9]{10,}/);
    expect(source).not.toMatch(/Bearer [A-Za-z0-9._-]{16,}/);
    expect(source).not.toMatch(/ACCESS_PIN|SESSION_SECRET|MCP_BEARER_TOKEN\s*=/);
  });
});
