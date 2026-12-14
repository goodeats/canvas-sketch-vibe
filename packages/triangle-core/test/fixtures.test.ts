import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generate, parseRecipe, renderSvg, resolveStackedDesigns } from '../src/index.js';
import { quadrant2x2Uri } from './png-uri.js';

const fixturesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes');
const fixtures = readdirSync(fixturesRoot)
  .filter((dir) => /^v\d+$/.test(dir))
  .flatMap((version) =>
    readdirSync(join(fixturesRoot, version))
      .filter((file) => file.endsWith('.json'))
      .map((file) => ({ version, name: basename(file, '.json'), path: join(fixturesRoot, version, file) }))
  );

const goldenSeed = 'golden';

/**
 * PAT-121: stroke-less tessellate SVGs changed on engine 2.7.0. Existing
 * `__goldens__/v1/<name>.svg` files stay frozen (pinned tests cover them);
 * current-engine snapshots use a new `.2-7-0.svg` suffix so pr-guard stays green.
 */
const CURRENT_ENGINE_SVG_SUFFIX: Record<string, string> = {
  'tessellate-palette-random': '.2-7-0',
  'tessellate-palette-loop': '.2-7-0',
  'tessellate-jitter': '.2-7-0',
  // New framed fixture only exists on 2.8.0+ (clipPath); older engines are untested here.
  'tessellate-framed': '.2-8-0',
  // Rotatable tessellate (PAT-124) is 2.9.0-only.
  'tessellate-angle-0': '.2-9-0',
  'tessellate-angle-ne': '.2-9-0',
  'tessellate-angle-17': '.2-9-0',
  // Per-layer transform.rotate (PAT-251) is 2.10.0-only.
  'layer-rotate-grid-0': '.2-10-0',
  'layer-rotate-grid-45': '.2-10-0',
  'layer-rotate-grid-17': '.2-10-0',
  'layer-rotate-tessellate-0': '.2-10-0',
  'layer-rotate-tessellate-45': '.2-10-0',
  'layer-rotate-tessellate-17': '.2-10-0',
  'layer-rotate-scatter-0': '.2-10-0',
  'layer-rotate-scatter-45': '.2-10-0',
  'layer-rotate-scatter-17': '.2-10-0',
  // Stackable fills and strokes (PAT-262) are 2.11.0-only.
  'paint-stack': '.2-11-0',
  // Stackable design lists (PAT-264) are 2.12.0-only.
  'design-stack': '.2-12-0',
  // Weighted palette entries (PAT-90) are 2.13.0-only.
  'weighted-palette': '.2-13-0'
};

describe('recipe fixtures (every schema version, forever)', () => {
  it('has fixtures to check', () => {
    expect(fixtures.length).toBeGreaterThan(0);
  });

  for (const fixture of fixtures) {
    describe(`${fixture.version}/${fixture.name}`, () => {
      const recipe = parseRecipe(JSON.parse(readFileSync(fixture.path, 'utf8')));

      it('renders the golden SVG for a fixed seed', async () => {
        const svg = renderSvg(generate(recipe, goldenSeed));
        const suffix = CURRENT_ENGINE_SVG_SUFFIX[fixture.name] ?? '';
        await expect(svg).toMatchFileSnapshot(
          join('__goldens__', fixture.version, `${fixture.name}${suffix}.svg`)
        );
      });

      it('reproduces the same roll for the same seed and a new arrangement for a new seed', () => {
        const first = generate(recipe, 'same');
        expect(generate(recipe, 'same')).toEqual(first);
        if (resolveStackedDesigns(recipe.layers[0]!.designs).layout.style === 'random') {
          expect(generate(recipe, 'other').items).not.toEqual(first.items);
        }
      });
    });
  }
});

describe('random streams are independent per design', () => {
  const recipe = parseRecipe(JSON.parse(readFileSync(join(fixturesRoot, 'v1', 'green-field.json'), 'utf8')));
  const designs = recipe.layers[0]!.designs;
  const variant = (overrides: Partial<typeof designs>) =>
    generate(
      { ...recipe, layers: [{ ...recipe.layers[0]!, designs: { ...designs, ...overrides } }] },
      'keep'
    );
  const base = generate(recipe, 'keep');
  const composition = (scene: typeof base) => scene.items.map(({ x, y, rotation }) => ({ x, y, rotation }));

  it('changing fill and stroke keeps positions and rotations', () => {
    const recolored = variant({
      fill: { basis: 'random' },
      stroke: { basis: 'palette-random' },
      palette: ['#000000', '#ffffff']
    });
    expect(composition(recolored)).toEqual(composition(base));
    expect(recolored.items.map((item) => item.fill)).not.toEqual(base.items.map((item) => item.fill));
  });

  it('changing size keeps positions', () => {
    const resized = variant({ size: { ...designs.size, min: 10, max: 20 } });
    expect(composition(resized)).toEqual(composition(base));
  });

  it('match-stroke fill keeps positions and rotations', () => {
    const matched = variant({
      fill: { basis: 'match-stroke', colors: ['#ffffff'] },
      stroke: { basis: 'defined', color: '#ffffff' }
    });
    expect(composition(matched)).toEqual(composition(base));
    expect(matched.items.every((item) => item.fill === '#ffffff' && item.stroke === '#ffffff')).toBe(true);
  });

  it('pixel fill keeps positions and rotations', () => {
    const sampled = variant({
      fill: { basis: 'pixel' },
      image: { source: { type: 'data-uri', uri: quadrant2x2Uri }, fit: 'cover' }
    });
    expect(composition(sampled)).toEqual(composition(base));
  });
});
