import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertReleasedEngine,
  CLI_RERENDER_RECOVERY_HINT,
  ENGINE_VERSION,
  generate,
  generatePinned,
  isReleasedEngine,
  MCP_RERENDER_RECOVERY_HINT,
  MissingEngineError,
  parseRecipe,
  RELEASED_ENGINE_VERSIONS,
  renderSvg
} from '../src/index.js';
import type { Scene } from '../src/scene.js';
import { artwork } from './artwork.js';

const packageRoot = join(import.meta.dirname, '..');
const compatRoot = join(packageRoot, 'fixtures', 'engine-compat');
const recipesRoot = join(packageRoot, 'fixtures', 'recipes');
const cyanOutlines = JSON.parse(
  readFileSync(join(recipesRoot, 'v1', 'cyan-outlines.json'), 'utf8')
) as unknown;

describe('exact engine dispatcher', () => {
  it('retains current and historical engines as literal SemVer, not ranges', () => {
    expect(ENGINE_VERSION).toBe('2.22.0');
    expect(RELEASED_ENGINE_VERSIONS).toEqual([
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
      '2.10.0',
      '2.11.0',
      '2.12.0',
      '2.13.0',
      '2.14.0',
      '2.15.0',
      '2.16.0',
      '2.17.0',
      '2.18.0',
      '2.19.0',
      '2.20.0',
      '2.21.0',
      '2.22.0'
    ]);
    expect(RELEASED_ENGINE_VERSIONS).toContain(ENGINE_VERSION);
    expect(isReleasedEngine('1.0.0')).toBe(true);
    expect(isReleasedEngine('1.1.0')).toBe(true);
    expect(isReleasedEngine('1.2.0')).toBe(true);
    expect(isReleasedEngine('1.3.0')).toBe(true);
    expect(isReleasedEngine('1.4.0')).toBe(true);
    expect(isReleasedEngine('1.5.0')).toBe(true);
    expect(isReleasedEngine('1.6.0')).toBe(true);
    expect(isReleasedEngine('1.7.0')).toBe(true);
    expect(isReleasedEngine('2.0.0')).toBe(true);
    expect(isReleasedEngine('2.1.0')).toBe(true);
    expect(isReleasedEngine('2.2.0')).toBe(true);
    expect(isReleasedEngine('2.3.0')).toBe(true);
    expect(isReleasedEngine('2.4.0')).toBe(true);
    expect(isReleasedEngine('2.5.0')).toBe(true);
    expect(isReleasedEngine('2.6.0')).toBe(true);
    expect(isReleasedEngine('2.7.0')).toBe(true);
    expect(isReleasedEngine('2.8.0')).toBe(true);
    expect(isReleasedEngine('2.9.0')).toBe(true);
    expect(isReleasedEngine('2.10.0')).toBe(true);
    expect(isReleasedEngine('2.11.0')).toBe(true);
    expect(isReleasedEngine('2.12.0')).toBe(true);
    expect(isReleasedEngine('2.13.0')).toBe(true);
    expect(isReleasedEngine('2.14.0')).toBe(true);
    expect(isReleasedEngine('2.16.0')).toBe(true);
    expect(isReleasedEngine('2.15.0')).toBe(true);
    expect(isReleasedEngine('1.0.1')).toBe(false);
    expect(isReleasedEngine('0.9.0')).toBe(false);
    expect(isReleasedEngine('^1.0.0')).toBe(false);
  });

  it('stamps the pinned implementation, not the current engine, when dispatching 1.0.0', () => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(join(recipesRoot, 'v1', 'grid-minimal.json'), 'utf8'))
    );
    const pinned = generate(recipe, 'golden', '1.0.0');
    const current = generate(recipe, 'golden');
    expect(pinned.engineVersion).toBe('1.0.0');
    expect(current.engineVersion).toBe(ENGINE_VERSION);
    expect(artwork(pinned)).toEqual(artwork(current));
  });

  it('runs 1.0.0 (no match-stroke) and later engines (match-stroke) as distinct implementations', () => {
    const recipe = parseRecipe(cyanOutlines);
    expect(() => generate(recipe, 'golden', '1.0.0')).toThrow(
      /engine 1\.0\.0 does not support fill basis match-stroke/
    );
    const pinned = generate(recipe, 'golden', '1.1.0');
    expect(pinned.engineVersion).toBe('1.1.0');
    expect(pinned.items.some((item) => item.fill === '#00ffff')).toBe(true);
    expect(pinned.items.some((item) => item.fill === null && item.stroke !== '#00ffff')).toBe(true);
    const current = generate(recipe, 'golden');
    expect(current.engineVersion).toBe(ENGINE_VERSION);
    expect(artwork(current)).toEqual(artwork(pinned));
  });

  it('rejects a missing version with no current/same-major/certified-pair substitution', () => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(join(recipesRoot, 'v1', 'grid-minimal.json'), 'utf8'))
    );
    expect(() => generate(recipe, 'golden', '1.0.1')).toThrow(MissingEngineError);
    try {
      generate(recipe, 'golden', '1.0.1');
    } catch (error) {
      expect(error).toBeInstanceOf(MissingEngineError);
      const missing = error as MissingEngineError;
      expect(missing.storedEngine).toBe('1.0.1');
      expect(missing.currentEngine).toBe(ENGINE_VERSION);
      expect(missing.available).toEqual([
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
        '2.10.0',
        '2.11.0',
        '2.12.0',
        '2.13.0',
        '2.14.0',
        '2.15.0',
        '2.16.0',
        '2.17.0',
        '2.18.0',
        '2.19.0',
        '2.20.0',
        '2.21.0',
        '2.22.0'
      ]);
      expect(missing.message).toContain('1.0.1');
      expect(missing.message).not.toContain('certified');
    }
  });

  it('resize errors name roll id, both versions, width, and the omit-width recovery hint', () => {
    expect(() =>
      assertReleasedEngine('1.0.1', {
        rollId: 'roll-abc',
        width: 800,
        recoveryHint: MCP_RERENDER_RECOVERY_HINT
      })
    ).toThrow(MissingEngineError);
    try {
      generatePinned(
        parseRecipe(JSON.parse(readFileSync(join(recipesRoot, 'v1', 'grid-minimal.json'), 'utf8'))),
        'golden',
        '1.0.1',
        { rollId: 'roll-abc', width: 800, recoveryHint: MCP_RERENDER_RECOVERY_HINT }
      );
    } catch (error) {
      expect(error).toBeInstanceOf(MissingEngineError);
      const missing = error as MissingEngineError;
      expect(missing.message).toContain('roll-abc');
      expect(missing.message).toContain('1.0.1');
      expect(missing.message).toContain(ENGINE_VERSION);
      expect(missing.message).toContain('800');
      expect(missing.message).toContain(MCP_RERENDER_RECOVERY_HINT);
      expect(missing.rollId).toBe('roll-abc');
      expect(missing.storedEngine).toBe('1.0.1');
      expect(missing.currentEngine).toBe(ENGINE_VERSION);
      expect(missing.width).toBe(800);
    }
    expect(CLI_RERENDER_RECOVERY_HINT).toContain('Drop --width');
  });

  const frozenDir = join(compatRoot, '1.0.0');
  const scenes = existsSync(frozenDir)
    ? readdirSync(frozenDir).filter((file) => file.endsWith('.scene.json'))
    : [];

  it('keeps frozen 1.0.0 scene JSON and SVG goldens for historical recipes', () => {
    expect(existsSync(frozenDir), `missing ${frozenDir}`).toBe(true);
    expect(scenes.length).toBeGreaterThan(1);
  });

  for (const file of scenes) {
    const name = basename(file, '.scene.json');
    it(`${name}: dispatcher 1.0.0 matches the frozen scene and SVG exactly`, () => {
      const golden = JSON.parse(readFileSync(join(frozenDir, file), 'utf8')) as Scene;
      expect(golden.engineVersion).toBe('1.0.0');
      const recipe = parseRecipe(
        JSON.parse(readFileSync(join(recipesRoot, `v${golden.schemaVersion}`, `${name}.json`), 'utf8'))
      );
      const pinned = generate(recipe, golden.seed, '1.0.0');
      expect(pinned).toEqual(golden);
      const goldenSvg = readFileSync(join(frozenDir, `${name}.svg`), 'utf8');
      expect(renderSvg(pinned)).toBe(goldenSvg);
      const current = generate(recipe, golden.seed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(artwork(current)).toEqual(artwork(golden));
      expect(renderSvg(current)).toBe(goldenSvg);
    });
  }

  const frozen11 = join(compatRoot, '1.1.0');
  const scenes11 = existsSync(frozen11)
    ? readdirSync(frozen11).filter((file) => file.endsWith('.scene.json'))
    : [];

  it('keeps frozen 1.1.0 scene JSON and SVG goldens', () => {
    expect(existsSync(frozen11), `missing ${frozen11}`).toBe(true);
    expect(scenes11.length).toBeGreaterThan(0);
  });

  for (const file of scenes11) {
    const name = basename(file, '.scene.json');
    it(`${name}: dispatcher 1.1.0 matches the frozen scene and SVG exactly`, () => {
      const golden = JSON.parse(readFileSync(join(frozen11, file), 'utf8')) as Scene;
      expect(golden.engineVersion).toBe('1.1.0');
      const recipe = parseRecipe(
        JSON.parse(readFileSync(join(recipesRoot, `v${golden.schemaVersion}`, `${name}.json`), 'utf8'))
      );
      const pinned = generate(recipe, golden.seed, '1.1.0');
      expect(pinned).toEqual(golden);
      const goldenSvg = readFileSync(join(frozen11, `${name}.svg`), 'utf8');
      expect(renderSvg(pinned)).toBe(goldenSvg);
      const current = generate(recipe, golden.seed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(artwork(current)).toEqual(artwork(golden));
      expect(renderSvg(current)).toBe(goldenSvg);
    });
  }

  const frozen12 = join(compatRoot, '1.2.0');
  const scenes12 = existsSync(frozen12)
    ? readdirSync(frozen12).filter((file) => file.endsWith('.scene.json'))
    : [];

  it('keeps frozen 1.2.0 scene JSON and SVG goldens', () => {
    expect(existsSync(frozen12), `missing ${frozen12}`).toBe(true);
    expect(scenes12.length).toBeGreaterThan(0);
  });

  for (const file of scenes12) {
    const name = basename(file, '.scene.json');
    it(`${name}: dispatcher 1.2.0 matches the frozen scene and SVG exactly`, () => {
      const golden = JSON.parse(readFileSync(join(frozen12, file), 'utf8')) as Scene;
      expect(golden.engineVersion).toBe('1.2.0');
      const recipe = parseRecipe(
        JSON.parse(readFileSync(join(recipesRoot, `v${golden.schemaVersion}`, `${name}.json`), 'utf8'))
      );
      const pinned = generate(recipe, golden.seed, '1.2.0');
      expect(pinned).toEqual(golden);
      const goldenSvg = readFileSync(join(frozen12, `${name}.svg`), 'utf8');
      expect(renderSvg(pinned)).toBe(goldenSvg);
      const current = generate(recipe, golden.seed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(artwork(current)).toEqual(artwork(golden));
      expect(renderSvg(current)).toBe(goldenSvg);
    });
  }

  const frozen13 = join(compatRoot, '1.3.0');
  const scenes13 = existsSync(frozen13)
    ? readdirSync(frozen13).filter((file) => file.endsWith('.scene.json'))
    : [];

  it('keeps frozen 1.3.0 scene JSON and SVG goldens', () => {
    expect(existsSync(frozen13), `missing ${frozen13}`).toBe(true);
    expect(scenes13.length).toBeGreaterThan(0);
  });

  for (const file of scenes13) {
    const name = basename(file, '.scene.json');
    it(`${name}: dispatcher 1.3.0 matches the frozen scene and SVG exactly`, () => {
      const golden = JSON.parse(readFileSync(join(frozen13, file), 'utf8')) as Scene;
      expect(golden.engineVersion).toBe('1.3.0');
      const recipe = parseRecipe(
        JSON.parse(readFileSync(join(recipesRoot, `v${golden.schemaVersion}`, `${name}.json`), 'utf8'))
      );
      const pinned = generate(recipe, golden.seed, '1.3.0');
      expect(pinned).toEqual(golden);
      const goldenSvg = readFileSync(join(frozen13, `${name}.svg`), 'utf8');
      expect(renderSvg(pinned)).toBe(goldenSvg);
      const current = generate(recipe, golden.seed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(artwork(current)).toEqual(artwork(golden));
      expect(renderSvg(current)).toBe(goldenSvg);
    });
  }

  const frozen14 = join(compatRoot, '1.4.0');
  const scenes14 = existsSync(frozen14)
    ? readdirSync(frozen14).filter((file) => file.endsWith('.scene.json'))
    : [];

  it('keeps frozen 1.4.0 scene JSON and SVG goldens', () => {
    expect(existsSync(frozen14), `missing ${frozen14}`).toBe(true);
    expect(scenes14.length).toBeGreaterThan(0);
  });

  for (const file of scenes14) {
    const name = basename(file, '.scene.json');
    it(`${name}: dispatcher 1.4.0 matches the frozen scene and SVG exactly`, () => {
      const golden = JSON.parse(readFileSync(join(frozen14, file), 'utf8')) as Scene;
      expect(golden.engineVersion).toBe('1.4.0');
      const recipe = parseRecipe(
        JSON.parse(readFileSync(join(recipesRoot, `v${golden.schemaVersion}`, `${name}.json`), 'utf8'))
      );
      const pinned = generate(recipe, golden.seed, '1.4.0');
      expect(pinned).toEqual(golden);
      const goldenSvg = readFileSync(join(frozen14, `${name}.svg`), 'utf8');
      expect(renderSvg(pinned)).toBe(goldenSvg);
      const current = generate(recipe, golden.seed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(artwork(current)).toEqual(artwork(golden));
      expect(renderSvg(current)).toBe(goldenSvg);
    });
  }

  const frozen15 = join(compatRoot, '1.5.0');
  const scenes15 = existsSync(frozen15)
    ? readdirSync(frozen15).filter((file) => file.endsWith('.scene.json'))
    : [];

  it('keeps frozen 1.5.0 scene JSON and SVG goldens', () => {
    expect(existsSync(frozen15), `missing ${frozen15}`).toBe(true);
    expect(scenes15.length).toBeGreaterThan(0);
  });

  for (const file of scenes15) {
    const name = basename(file, '.scene.json');
    it(`${name}: dispatcher 1.5.0 matches the frozen scene and SVG exactly`, () => {
      const golden = JSON.parse(readFileSync(join(frozen15, file), 'utf8')) as Scene;
      expect(golden.engineVersion).toBe('1.5.0');
      const recipe = parseRecipe(
        JSON.parse(readFileSync(join(recipesRoot, `v${golden.schemaVersion}`, `${name}.json`), 'utf8'))
      );
      const pinned = generate(recipe, golden.seed, '1.5.0');
      expect(pinned).toEqual(golden);
      const goldenSvg = readFileSync(join(frozen15, `${name}.svg`), 'utf8');
      expect(renderSvg(pinned)).toBe(goldenSvg);
      const current = generate(recipe, golden.seed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(artwork(current)).toEqual(artwork(golden));
      expect(renderSvg(current)).toBe(goldenSvg);
    });
  }

  const frozen16 = join(compatRoot, '1.6.0');
  const scenes16 = existsSync(frozen16)
    ? readdirSync(frozen16).filter((file) => file.endsWith('.scene.json'))
    : [];

  it('keeps frozen 1.6.0 scene JSON and SVG goldens', () => {
    expect(existsSync(frozen16), `missing ${frozen16}`).toBe(true);
    expect(scenes16.length).toBeGreaterThan(0);
  });

  for (const file of scenes16) {
    const name = basename(file, '.scene.json');
    it(`${name}: dispatcher 1.6.0 matches the frozen scene and SVG exactly`, () => {
      const golden = JSON.parse(readFileSync(join(frozen16, file), 'utf8')) as Scene;
      expect(golden.engineVersion).toBe('1.6.0');
      const recipe = parseRecipe(
        JSON.parse(readFileSync(join(recipesRoot, `v${golden.schemaVersion}`, `${name}.json`), 'utf8'))
      );
      const pinned = generate(recipe, golden.seed, '1.6.0');
      expect(pinned).toEqual(golden);
      const goldenSvg = readFileSync(join(frozen16, `${name}.svg`), 'utf8');
      expect(renderSvg(pinned)).toBe(goldenSvg);
      const current = generate(recipe, golden.seed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(artwork(current)).toEqual(artwork(golden));
      expect(renderSvg(current)).toBe(goldenSvg);
    });
  }
});
