import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { applyToneHex, hexToOklch } from '../src/engines/color-v2-3-0.js';
import {
  ENGINE_VERSION,
  generate,
  parseRecipe,
  RecipeError,
  renderSvg,
  validateRecipe
} from '../src/index.js';
import type { SceneItem } from '../src/scene.js';
import { quadrant2x2Uri } from './png-uri.js';

const recipesRoot = join(import.meta.dirname, '..', 'fixtures', 'recipes', 'v1');
const goldenSeed = 'golden';
const historicalPins = [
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
  '2.2.0'
] as const;

const whiteMatch = {
  type: 'color' as const,
  color: '#ffffff',
  tolerance: 0
};

function baseRecipe(input: {
  width?: number;
  height?: number;
  uri?: string;
  fit?: 'cover' | 'contain' | 'fill';
  layout?: Record<string, unknown>;
  fill?: Record<string, unknown>;
  stroke?: Record<string, unknown>;
  rotate?: Record<string, unknown>;
  size?: Record<string, unknown>;
  tone?: Record<string, unknown>;
  placement?: Record<string, unknown>;
  background?: string;
}): Record<string, unknown> {
  const uri = input.uri ?? quadrant2x2Uri;
  return {
    schemaVersion: 1,
    canvas: {
      width: input.width ?? 100,
      height: input.height ?? 100,
      background: input.background ?? '#101014'
    },
    layers: [
      {
        designs: {
          layout: input.layout ?? { style: 'grid', rows: 2, columns: 2 },
          size: input.size ?? { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
          palette: ['#c2410c'],
          fill: input.fill ?? { basis: 'defined', color: '#c2410c' },
          stroke: input.stroke ?? { basis: 'none' },
          rotate: input.rotate ?? { basis: 'defined', value: 0 },
          image: { source: { type: 'data-uri', uri }, fit: input.fit ?? 'fill' },
          ...(input.placement === undefined ? {} : { placement: input.placement }),
          ...(input.tone === undefined ? {} : { tone: input.tone })
        }
      }
    ]
  };
}

function withoutTone(recipe: ReturnType<typeof parseRecipe>) {
  return {
    ...recipe,
    layers: recipe.layers.map((layer) => ({
      ...layer,
      designs: { ...layer.designs, tone: undefined }
    }))
  };
}

function issueText(recipe: unknown) {
  try {
    parseRecipe(recipe);
    return '';
  } catch (error) {
    return error instanceof RecipeError ? error.message : String(error);
  }
}

function geometry(items: SceneItem[]) {
  return items.map(({ x, y, size, rotation }) => ({ x, y, size, rotation }));
}

describe('tone colour maths', () => {
  it('shifts known colours by ±0.2 and clamps at L=0 / L=1', () => {
    expect(applyToneHex('#c2410c', 'shift', -0.2, 0)).toBe('#7d0000');
    expect(applyToneHex('#c2410c', 'shift', 0.2, 0)).toBe('#ff8256');
    expect(applyToneHex('#ff0000', 'shift', -0.2, 0)).toBe('#b40000');
    expect(applyToneHex('#ff0000', 'shift', 0.2, 0)).toBe('#ff6f59');
    expect(applyToneHex('#000000', 'shift', -0.2, 0)).toBe('#000000');
    expect(applyToneHex('#ffffff', 'shift', 0.2, 0)).toBe('#ffffff');
    expect(applyToneHex('#000000', 'shift', -1, 0)).toBe('#000000');
    expect(applyToneHex('#ffffff', 'shift', 1, 0)).toBe('#ffffff');
    expect(hexToOklch(applyToneHex('#000000', 'shift', -1, 0)).l).toBe(0);
    expect(hexToOklch(applyToneHex('#ffffff', 'shift', 1, 0)).l).toBeCloseTo(1, 6);
  });

  it('scales proportional shifts by Lp', () => {
    expect(applyToneHex('#c2410c', 'proportional', 0.3, 0)).toBe('#c2410c');
    expect(applyToneHex('#c2410c', 'proportional', 0.3, 0.5)).toBe('#f77246');
    expect(applyToneHex('#c2410c', 'proportional', 0.3, 1)).toBe('#ffa276');
    expect(applyToneHex('#808080', 'proportional', 0.3, 0)).toBe('#808080');
    expect(applyToneHex('#808080', 'proportional', 0.3, 0.5)).toBe('#aeaeae');
    expect(applyToneHex('#808080', 'proportional', 0.3, 1)).toBe('#dedede');
  });
});

describe('tone schema paths', () => {
  it('requires designs.image at layers[i].designs.image', () => {
    const input = baseRecipe({
      tone: { when: { match: whiteMatch }, amount: -0.2 }
    });
    delete (input.layers as { designs: { image?: unknown } }[])[0]!.designs.image;
    const text = issueText(input);
    expect(text).toMatch(/tone requires designs\.image/);
    expect(text).toMatch(/layers\/0\/designs\/image|layers\[0\]\.designs\.image/);
  });

  it('rejects empty or duplicate targets at …tone.targets', () => {
    expect(
      issueText(baseRecipe({ tone: { when: { match: whiteMatch }, targets: [], amount: -0.1 } }))
    ).toMatch(/targets/);
    expect(
      issueText(
        baseRecipe({
          tone: { when: { match: whiteMatch }, targets: ['fill', 'fill'], amount: -0.1 }
        })
      )
    ).toMatch(/targets must be unique/);
  });

  it('rejects non-finite, zero, and out-of-range amount at …tone.amount', () => {
    for (const amount of [0, 1.5, -1.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const text = issueText(baseRecipe({ tone: { when: { match: whiteMatch }, amount } }));
      expect(text).toMatch(/amount/);
    }
  });

  it('defaults targets to fill and mode to shift', () => {
    const tone = parseRecipe(baseRecipe({ tone: { when: { match: whiteMatch }, amount: -0.15 } })).layers[0]
      ?.designs.tone;
    expect(tone?.targets).toEqual(['fill']);
    expect(tone?.mode).toBe('shift');
  });
});

describe('tone generation (engine 2.3.0)', () => {
  it('leaves recipes without tone byte-identical and does not move geometry when tone is present', () => {
    const plain = parseRecipe(baseRecipe({ fill: { basis: 'pixel' } }));
    const toned = parseRecipe(
      baseRecipe({
        fill: { basis: 'pixel' },
        tone: { when: { match: whiteMatch }, mode: 'shift', amount: -0.2 }
      })
    );
    const plainScene = generate(plain, goldenSeed);
    const tonedScene = generate(toned, goldenSeed);
    expect(geometry(tonedScene.items)).toEqual(geometry(plainScene.items));
    expect(generate(withoutTone(toned), goldenSeed)).toEqual(plainScene);
    expect(plainScene.engineVersion).toBe('2.10.0');
    expect(ENGINE_VERSION).toBe('2.10.0');
  });

  it('darkens only the matched quadrant fill', () => {
    const recipe = parseRecipe(
      baseRecipe({
        fill: { basis: 'pixel' },
        tone: { when: { match: whiteMatch }, mode: 'shift', amount: -0.2 }
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.items.map((item) => item.fill)).toEqual([
      '#ff0000',
      '#00ff00',
      '#0000ff',
      applyToneHex('#ffffff', 'shift', -0.2, 0)
    ]);
  });

  it('honours fill-only, stroke-only, and both targets; leaves null untouched', () => {
    const strokeRecipe = parseRecipe(
      baseRecipe({
        fill: { basis: 'none' },
        stroke: { basis: 'defined', color: '#ff0000' },
        tone: {
          when: { match: { type: 'channel', channel: 'luminance', min: 0, max: 1 } },
          targets: ['stroke'],
          mode: 'shift',
          amount: -0.2
        }
      })
    );
    const stroked = generate(strokeRecipe, goldenSeed);
    expect(stroked.items.every((item) => item.fill === null)).toBe(true);
    expect(stroked.items.every((item) => item.stroke === '#b40000')).toBe(true);

    const both = generate(
      parseRecipe(
        baseRecipe({
          fill: { basis: 'defined', color: '#c2410c' },
          stroke: { basis: 'defined', color: '#ff0000' },
          tone: {
            when: { match: { type: 'channel', channel: 'luminance', min: 0, max: 1 } },
            targets: ['fill', 'stroke'],
            mode: 'shift',
            amount: -0.2
          }
        })
      ),
      goldenSeed
    );
    expect(both.items[0]?.fill).toBe('#7d0000');
    expect(both.items[0]?.stroke).toBe('#b40000');
  });

  it('binds match-stroke against the untoned stroke, then tones', () => {
    const recipe = parseRecipe(
      baseRecipe({
        fill: { basis: 'match-stroke', colors: ['#ff0000'] },
        stroke: { basis: 'defined', color: '#ff0000' },
        tone: {
          when: { match: { type: 'channel', channel: 'luminance', min: 0, max: 1 } },
          targets: ['fill', 'stroke'],
          mode: 'shift',
          amount: -0.2
        }
      })
    );
    const scene = generate(recipe, goldenSeed);
    expect(scene.items[0]?.fill).toBe('#b40000');
    expect(scene.items[0]?.stroke).toBe('#b40000');
  });

  it('rejects tone on every older pin', () => {
    const recipe = parseRecipe(
      baseRecipe({
        tone: { when: { match: whiteMatch }, amount: -0.1 }
      })
    );
    for (const pin of historicalPins) {
      expect(() => generate(recipe, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support tone`)
      );
    }
  });

  it('matches the tone-darken-quadrant fixture golden', () => {
    const recipe = parseRecipe(
      JSON.parse(readFileSync(join(recipesRoot, 'tone-darken-quadrant.json'), 'utf8'))
    );
    // Pin 2.3.0: tone landed there; scene stays byte-identical on later minors without sample/letterbox.
    const scene = generate(recipe, goldenSeed, '2.3.0');
    expect(scene.engineVersion).toBe('2.3.0');
    const current = generate(recipe, goldenSeed);
    expect(current.engineVersion).toBe(ENGINE_VERSION);
    expect(current.items).toEqual(scene.items);
    expect(renderSvg(current)).toBe(renderSvg(scene));
    const svg = renderSvg(scene);
    const goldenDir = join(import.meta.dirname, '__goldens__', 'v1');
    expect(`${JSON.stringify(scene, null, 2)}\n`).toBe(
      readFileSync(join(goldenDir, 'tone-darken-quadrant.scene.json'), 'utf8')
    );
    expect(svg).toBe(readFileSync(join(goldenDir, 'tone-darken-quadrant.svg'), 'utf8'));
    const png = new Resvg(svg).render().asPng();
    expect(Buffer.from(png)).toEqual(readFileSync(join(goldenDir, 'tone-darken-quadrant.png')));
    expect(validateRecipe(recipe).warnings).toEqual([]);
  });
});
