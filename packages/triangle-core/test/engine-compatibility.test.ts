import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertCanRerenderRoll,
  CERTIFIED_ENGINE_PAIRS,
  CLI_RERENDER_RECOVERY_HINT,
  canRerenderRoll,
  ENGINE_VERSION,
  generate,
  MCP_RERENDER_RECOVERY_HINT,
  parseRecipe,
  renderSvg,
  UnverifiedEngineError
} from '../src/index.js';
import type { Scene } from '../src/scene.js';

const packageRoot = join(import.meta.dirname, '..');
const compatRoot = join(packageRoot, 'fixtures', 'engine-compat');
const recipesRoot = join(packageRoot, 'fixtures', 'recipes');

function artwork(scene: Scene) {
  const { engineVersion: _engineVersion, ...rest } = scene;
  return rest;
}

describe('certified engine pairs', () => {
  it('lists explicit from→current pairs with no semver-range inference', () => {
    expect(ENGINE_VERSION).toBe('1.1.0');
    expect(CERTIFIED_ENGINE_PAIRS.length).toBeGreaterThan(0);
    for (const pair of CERTIFIED_ENGINE_PAIRS) {
      expect(pair.to).toBe(ENGINE_VERSION);
      expect(pair.from).toMatch(/^\d+\.\d+\.\d+$/);
      expect(pair.to).toMatch(/^\d+\.\d+\.\d+$/);
      expect(pair.from).not.toMatch(/[\^~*xX]/);
      expect(pair.to).not.toMatch(/[\^~*xX]/);
    }
    expect(canRerenderRoll('1.0.1')).toBe(false);
    expect(canRerenderRoll('1.0.0')).toBe(true);
    expect(canRerenderRoll(ENGINE_VERSION)).toBe(true);
    expect(canRerenderRoll('0.9.0')).toBe(false);
  });

  it('rejects unverified pairs with rollId, versions, width, and recovery hint', () => {
    expect(() =>
      assertCanRerenderRoll({
        rollId: 'roll-abc',
        storedEngine: '1.0.1',
        width: 800,
        recoveryHint: MCP_RERENDER_RECOVERY_HINT
      })
    ).toThrow(UnverifiedEngineError);
    try {
      assertCanRerenderRoll({
        rollId: 'roll-abc',
        storedEngine: '1.0.1',
        width: 800,
        recoveryHint: MCP_RERENDER_RECOVERY_HINT
      });
    } catch (error) {
      expect(error).toBeInstanceOf(UnverifiedEngineError);
      const rejected = error as UnverifiedEngineError;
      expect(rejected.message).toContain('roll-abc');
      expect(rejected.message).toContain('1.0.1');
      expect(rejected.message).toContain(ENGINE_VERSION);
      expect(rejected.message).toContain('800');
      expect(rejected.message).toContain(MCP_RERENDER_RECOVERY_HINT);
      expect(rejected.rollId).toBe('roll-abc');
      expect(rejected.storedEngine).toBe('1.0.1');
      expect(rejected.currentEngine).toBe(ENGINE_VERSION);
      expect(rejected.width).toBe(800);
    }
    expect(CLI_RERENDER_RECOVERY_HINT).toContain('Drop --width');
  });

  for (const pair of CERTIFIED_ENGINE_PAIRS) {
    const dir = join(compatRoot, pair.from);
    const scenes = existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith('.scene.json')) : [];

    describe(`${pair.from} → ${pair.to}`, () => {
      it('has frozen scene JSON and SVG goldens for supported legacy recipes', () => {
        expect(existsSync(dir), `missing ${dir}`).toBe(true);
        expect(scenes.length).toBeGreaterThan(1);
      });

      for (const file of scenes) {
        const name = basename(file, '.scene.json');
        it(`${name}: current engine matches frozen scene artwork and SVG`, () => {
          const golden = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Scene;
          expect(golden.engineVersion).toBe(pair.from);
          const recipePath = join(recipesRoot, `v${golden.schemaVersion}`, `${name}.json`);
          const recipe = parseRecipe(JSON.parse(readFileSync(recipePath, 'utf8')));
          const current = generate(recipe, golden.seed);
          expect(current.engineVersion).toBe(ENGINE_VERSION);
          expect(artwork(current)).toEqual(artwork(golden));
          const goldenSvg = readFileSync(join(dir, `${name}.svg`), 'utf8');
          expect(renderSvg(current)).toBe(goldenSvg);
          expect(renderSvg(golden)).toBe(goldenSvg);
        });
      }
    });
  }
});
