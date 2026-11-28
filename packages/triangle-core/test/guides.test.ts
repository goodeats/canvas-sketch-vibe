import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, parseRecipe } from '../src/index.js';

// Guides in docs/guides/ show real engine output. Keep them honest: every recipe parses, every image was
// rendered by this engine version, and the article references exactly what the manifest renders. Guides
// without a guide.json are narrative and only need their README.
const guidesDir = join(import.meta.dirname, '..', '..', '..', 'docs', 'guides');
const guides = existsSync(guidesDir)
  ? readdirSync(guidesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  : [];
const hasManifest = (guide: string) => existsSync(join(guidesDir, guide, 'guide.json'));
const imageGuides = guides.filter(hasManifest);
const narrativeGuides = guides.filter((guide) => !hasManifest(guide));

interface Manifest {
  engineVersion: string;
  width: number;
  images: { recipe: string; seed: string; width?: number }[];
}

describe.each(imageGuides)('guide %s', (guide) => {
  const dir = join(guidesDir, guide);
  const manifest = JSON.parse(readFileSync(join(dir, 'guide.json'), 'utf8')) as Manifest;
  const article = readFileSync(join(dir, 'README.md'), 'utf8');
  const rerender = `run \`npm run guide:render -- ${guide}\``;

  it('was rendered by the current engine version', () => {
    expect(manifest.engineVersion, `engine changed; ${rerender} and re-check the prose`).toBe(ENGINE_VERSION);
  });

  it('has a valid recipe and a rendered image for every manifest entry', () => {
    for (const { recipe, seed } of manifest.images) {
      const parsed = parseRecipe(JSON.parse(readFileSync(join(dir, recipe), 'utf8')));
      const image = `images/${parsed.name}-${seed}.png`;
      expect(existsSync(join(dir, image)), `${image} missing; ${rerender}`).toBe(true);
      expect(article, `README.md never shows ${image}`).toContain(image);
    }
  });

  it('has no orphaned recipes or images', () => {
    const recipes = new Set(manifest.images.map((entry) => entry.recipe));
    for (const file of readdirSync(join(dir, 'recipes'))) {
      expect(recipes.has(`recipes/${file}`), `recipes/${file} is not in guide.json`).toBe(true);
      expect(article, `README.md never links recipes/${file}`).toContain(`recipes/${file}`);
    }
    const images = new Set(
      manifest.images.map(({ recipe, seed }) => {
        const { name } = JSON.parse(readFileSync(join(dir, recipe), 'utf8')) as { name: string };
        return `${name}-${seed}.png`;
      })
    );
    for (const file of readdirSync(join(dir, 'images'))) {
      expect(images.has(file), `images/${file} is not produced by guide.json; delete it or add it`).toBe(
        true
      );
    }
  });
});

describe.each(narrativeGuides)('narrative guide %s', (guide) => {
  it('has a README and no stray image manifest', () => {
    const dir = join(guidesDir, guide);
    expect(existsSync(join(dir, 'README.md')), `${guide}/README.md missing`).toBe(true);
    expect(existsSync(join(dir, 'guide.json')), `${guide}/guide.json needs a full image guide`).toBe(false);
  });
});
