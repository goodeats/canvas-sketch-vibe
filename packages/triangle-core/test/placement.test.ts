import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { samplePixelColor } from '../src/engines/image-v1-4-0.js';
import { samplePixelRgba } from '../src/engines/image-v2-1-0.js';
import {
  hexToOklab,
  hueInRange,
  oklabDeltaE,
  pixelConditionMatches,
  srgb8ToOklab,
  srgbToHsl
} from '../src/engines/pixel-condition-v2-1-0.js';
import { createStream } from '../src/engines/rng-v2-1-0.js';
import { decodePngDataUri } from '../src/image/png-data-uri.js';
import {
  ENGINE_VERSION,
  generate,
  parseRecipe,
  RecipeError,
  renderSvg,
  validateRecipe
} from '../src/index.js';
import type { PixelCondition } from '../src/recipe/schema-v1.js';
import type { SceneItem } from '../src/scene.js';
import { quadrant2x2Uri, rgbaPngDataUri } from './png-uri.js';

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
  '2.0.0'
] as const;

const whiteMatch = {
  type: 'color' as const,
  color: '#ffffff',
  tolerance: 0
};

function condition(partial: {
  match?: PixelCondition['match'];
  alpha?: PixelCondition['alpha'];
  invert?: boolean;
}): PixelCondition {
  const when = parseRecipe(baseRecipe({ placement: { when: partial, action: 'skip' } })).layers[0]?.designs
    .placement?.when;
  if (!when) throw new Error('expected a placement condition');
  return when;
}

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
  frame?: Record<string, unknown>;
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
        ...(input.frame === undefined ? {} : { frame: input.frame }),
        designs: {
          layout: input.layout ?? { style: 'grid', rows: 2, columns: 2 },
          size: input.size ?? { min: 10, max: 10, format: 'percent', basis: 'canvas-width' },
          palette: ['#c2410c'],
          fill: input.fill ?? { basis: 'defined', color: '#c2410c' },
          stroke: input.stroke ?? { basis: 'none' },
          rotate: input.rotate ?? { basis: 'defined', value: 0 },
          image: { source: { type: 'data-uri', uri }, fit: input.fit ?? 'fill' },
          ...(input.placement === undefined ? {} : { placement: input.placement })
        }
      }
    ]
  };
}

function issueText(recipe: unknown) {
  try {
    parseRecipe(recipe);
  } catch (error) {
    if (!(error instanceof RecipeError)) throw error;
    return {
      paths: error.issues.map((issue) => issue.path.join('.')),
      message: error.message
    };
  }
  throw new Error('expected a RecipeError');
}

function withoutPlacement(recipe: ReturnType<typeof parseRecipe>) {
  const layer = recipe.layers[0];
  if (!layer) throw new Error('expected a layer');
  const { placement: _placement, ...designs } = layer.designs;
  return { ...recipe, layers: [{ ...layer, designs }] };
}

describe('pixel condition maths (engine 2.1.0)', () => {
  it('matches the published OKLab vector for #ff0000', () => {
    const lab = srgb8ToOklab({ r: 255, g: 0, b: 0, a: 255 });
    expect(lab.l).toBeCloseTo(0.627955, 5);
    expect(lab.a).toBeCloseTo(0.224863, 5);
    expect(lab.b).toBeCloseTo(0.125846, 5);
    expect(hexToOklab('#FF0000')).toEqual(lab);
  });

  it('treats ΔE_OK <= tolerance as a match, inclusive at the boundary', () => {
    const red = srgb8ToOklab({ r: 255, g: 0, b: 0, a: 255 });
    const near = srgb8ToOklab({ r: 250, g: 0, b: 0, a: 255 });
    const delta = oklabDeltaE(red, near);
    expect(delta).toBeGreaterThan(0);
    const pixel = { r: 250, g: 0, b: 0, a: 255 };
    expect(
      pixelConditionMatches(
        pixel,
        condition({ match: { type: 'color', color: '#ff0000', tolerance: delta } })
      )
    ).toBe(true);
    expect(
      pixelConditionMatches(
        pixel,
        condition({ match: { type: 'color', color: '#ff0000', tolerance: delta / 2 } })
      )
    ).toBe(false);
    expect(
      pixelConditionMatches(pixel, condition({ match: { type: 'color', color: '#ff0000', tolerance: 0 } }))
    ).toBe(false);
    expect(
      pixelConditionMatches(
        { r: 255, g: 0, b: 0, a: 255 },
        condition({ match: { type: 'color', color: '#ff0000', tolerance: 0 } })
      )
    ).toBe(true);
  });

  it('accepts each channel inside its inclusive bounds and rejects hue-less pixels', () => {
    const red = { r: 255, g: 0, b: 0, a: 255 };
    const white = { r: 255, g: 255, b: 255, a: 255 };
    expect(srgbToHsl(255, 0, 0)).toMatchObject({ h: 0, s: 1 });
    expect(hueInRange(0, 330, 30)).toBe(true);
    expect(hueInRange(350, 330, 30)).toBe(true);
    expect(hueInRange(30, 330, 30)).toBe(true);
    expect(hueInRange(120, 330, 30)).toBe(false);
    expect(hueInRange(0, 0, 360)).toBe(true);
    expect(hueInRange(180, 0, 360)).toBe(true);
    expect(hueInRange(0, 360, 360)).toBe(true);
    expect(hueInRange(10, 360, 360)).toBe(false);

    expect(
      pixelConditionMatches(
        red,
        condition({ match: { type: 'channel', channel: 'hsl-h', min: 330, max: 30 } })
      )
    ).toBe(true);
    expect(
      pixelConditionMatches(
        { r: 0, g: 255, b: 0, a: 255 },
        condition({ match: { type: 'channel', channel: 'hsl-h', min: 330, max: 30 } })
      )
    ).toBe(false);
    expect(
      pixelConditionMatches(
        white,
        condition({ match: { type: 'channel', channel: 'hsl-h', min: 0, max: 360 } })
      )
    ).toBe(false);
    expect(
      pixelConditionMatches(
        white,
        condition({ match: { type: 'channel', channel: 'oklch-h', min: 0, max: 360 } })
      )
    ).toBe(false);
    expect(
      pixelConditionMatches(
        red,
        condition({ match: { type: 'channel', channel: 'luminance', min: 0, max: 0.35 } })
      )
    ).toBe(true);
    expect(
      pixelConditionMatches(
        white,
        condition({ match: { type: 'channel', channel: 'luminance', min: 0, max: 0.35 } })
      )
    ).toBe(false);
    expect(
      pixelConditionMatches(
        red,
        condition({ match: { type: 'channel', channel: 'hsl-s', min: 0.9, max: 1 } })
      )
    ).toBe(true);
    expect(
      pixelConditionMatches(
        red,
        condition({ match: { type: 'channel', channel: 'hsl-l', min: 0.5, max: 0.5 } })
      )
    ).toBe(true);
    expect(
      pixelConditionMatches(
        red,
        condition({ match: { type: 'channel', channel: 'oklch-l', min: 0.6, max: 0.7 } })
      )
    ).toBe(true);
    expect(
      pixelConditionMatches(
        red,
        condition({ match: { type: 'channel', channel: 'oklch-c', min: 0.2, max: 0.5 } })
      )
    ).toBe(true);
    expect(
      pixelConditionMatches(
        red,
        condition({ match: { type: 'channel', channel: 'oklch-h', min: 0, max: 60 } })
      )
    ).toBe(true);
  });

  it('applies an explicit alpha range, otherwise excludes alpha below 128, then invert', () => {
    const faint = { r: 255, g: 255, b: 255, a: 127 };
    const solid = { r: 255, g: 255, b: 255, a: 128 };
    expect(pixelConditionMatches(faint, condition({ match: whiteMatch }))).toBe(false);
    expect(pixelConditionMatches(solid, condition({ match: whiteMatch }))).toBe(true);
    expect(pixelConditionMatches(faint, condition({ match: whiteMatch, alpha: { min: 0, max: 127 } }))).toBe(
      true
    );
    expect(pixelConditionMatches(solid, condition({ match: whiteMatch, alpha: { min: 0, max: 127 } }))).toBe(
      false
    );
    expect(pixelConditionMatches(solid, condition({ alpha: { min: 128, max: 255 } }))).toBe(true);
    expect(pixelConditionMatches(faint, condition({ match: whiteMatch, invert: true }))).toBe(true);
    expect(pixelConditionMatches(solid, condition({ match: whiteMatch, invert: true }))).toBe(false);
    expect(pixelConditionMatches(null, condition({ match: whiteMatch, invert: true }))).toBe(false);
  });

  it('returns raw RGBA and agrees with the 1.4.0 sampler on opaque pixels', () => {
    const buffer = decodePngDataUri(quadrant2x2Uri);
    const canvas = { width: 100, height: 100 };
    const opaque = samplePixelRgba(buffer, canvas, 'fill', 0, 0);
    expect(opaque).toEqual({ r: 255, g: 0, b: 0, a: 255 });
    expect(samplePixelColor(buffer, canvas, 'fill', 0, 0)).toBe('#ff0000');
    const faintUri = rgbaPngDataUri(1, 1, [[255, 0, 0, 100]]);
    const faint = decodePngDataUri(faintUri);
    expect(samplePixelRgba(faint, canvas, 'fill', 10, 10)).toEqual({ r: 255, g: 0, b: 0, a: 100 });
    expect(samplePixelColor(faint, canvas, 'fill', 10, 10)).toBeNull();
    const wide = decodePngDataUri(
      rgbaPngDataUri(2, 1, [
        [255, 0, 0, 255],
        [0, 0, 255, 255]
      ])
    );
    expect(samplePixelRgba(wide, canvas, 'contain', 50, 0)).toBeNull();
    expect(samplePixelRgba(wide, canvas, 'contain', 50, 50)?.b).toBeGreaterThan(0);
    expect(
      pixelConditionMatches(
        samplePixelRgba(wide, canvas, 'contain', 50, 0),
        condition({ match: whiteMatch, invert: true })
      )
    ).toBe(false);
  });
});

describe('placement schema', () => {
  it('requires an image, rejects maxAttempts without retry, and rejects retry on a fixed layout', () => {
    const missingImage = issueText({
      schemaVersion: 1,
      canvas: { width: 40, height: 40, background: '#000000' },
      layers: [
        {
          designs: {
            layout: { style: 'random', count: 4 },
            size: { min: 10, max: 10 },
            palette: ['#ffffff'],
            fill: { basis: 'defined', color: '#ffffff' },
            placement: { when: { match: whiteMatch }, action: 'skip' }
          }
        }
      ]
    });
    expect(missingImage.paths).toContain('layers.0.designs.image');
    expect(missingImage.message).toContain('layers[0].designs.image');

    const attempts = issueText(
      baseRecipe({ placement: { when: { match: whiteMatch }, action: 'skip', maxAttempts: 4 } })
    );
    expect(attempts.paths).toContain('layers.0.designs.placement.maxAttempts');
    expect(attempts.message).toContain('layers[0].designs.placement.maxAttempts');

    for (const layout of [
      { style: 'grid', rows: 2, columns: 2 },
      { style: 'tessellate', columns: 4 }
    ]) {
      const rejected = issueText(
        baseRecipe({
          layout,
          rotate: { basis: 'defined', value: 0 },
          placement: { when: { match: whiteMatch }, action: 'retry' }
        })
      );
      expect(rejected.paths).toContain('layers.0.designs.placement.action');
      expect(rejected.message).toContain('layers[0].designs.placement.action');
    }
  });

  it('reports bad colours, channels, and ranges on their own paths', () => {
    const color = issueText(
      baseRecipe({
        placement: { when: { match: { type: 'color', color: 'white', tolerance: 0 } }, action: 'skip' }
      })
    );
    expect(color.paths.some((path) => path.startsWith('layers.0.designs.placement.when.match'))).toBe(true);
    expect(color.message).toContain('layers[0].designs.placement.when.match');

    const tolerance = issueText(
      baseRecipe({
        placement: { when: { match: { type: 'color', color: '#ffffff', tolerance: 1.2 } }, action: 'skip' }
      })
    );
    expect(tolerance.paths).toContain('layers.0.designs.placement.when.match.tolerance');

    const channel = issueText(
      baseRecipe({
        placement: {
          when: { match: { type: 'channel', channel: 'luminance', min: 0.8, max: 0.2 } },
          action: 'skip'
        }
      })
    );
    expect(channel.paths).toContain('layers.0.designs.placement.when.match.max');
    expect(channel.message).toContain('layers[0].designs.placement.when.match.max');

    const chroma = issueText(
      baseRecipe({
        placement: {
          when: { match: { type: 'channel', channel: 'oklch-c', min: 0, max: 0.8 } },
          action: 'skip'
        }
      })
    );
    expect(chroma.message).toContain('oklch-c max must be between 0 and 0.5');

    const hue = issueText(
      baseRecipe({
        placement: {
          when: { match: { type: 'channel', channel: 'hsl-h', min: 400, max: 10 } },
          action: 'skip'
        }
      })
    );
    expect(hue.paths).toContain('layers.0.designs.placement.when.match.min');

    const alpha = issueText(
      baseRecipe({ placement: { when: { alpha: { min: 200, max: 10 } }, action: 'skip' } })
    );
    expect(alpha.paths).toContain('layers.0.designs.placement.when.alpha.max');

    const empty = issueText(baseRecipe({ placement: { when: {}, action: 'skip' } }));
    expect(empty.message).toContain('condition requires match or alpha');

    const missingAlphaMax = issueText(
      baseRecipe({ placement: { when: { alpha: { min: 10 } }, action: 'skip' } })
    );
    expect(missingAlphaMax.paths).toEqual(['layers.0.designs.placement.when.alpha.max']);
    expect(missingAlphaMax.message).toContain('max is required');
    expect(missingAlphaMax.message).not.toContain('expected number, received undefined');

    const validAlpha = parseRecipe(
      baseRecipe({ placement: { when: { alpha: { min: 0, max: 255 } }, action: 'skip' } })
    ).layers[0]?.designs.placement?.when;
    expect(validAlpha).toEqual({ alpha: { min: 0, max: 255 }, invert: false });

    expect(
      parseRecipe(
        baseRecipe({
          placement: {
            when: { match: { type: 'channel', channel: 'hsl-h', min: 330, max: 30 } },
            action: 'skip'
          }
        })
      ).layers[0]?.designs.placement?.when.invert
    ).toBe(false);
  });
});

describe('placement warnings', () => {
  const wideImage = rgbaPngDataUri(2, 1, [
    [255, 0, 0, 255],
    [0, 0, 255, 255]
  ]);

  it('warns about a contain letterbox but still validates and generates', () => {
    const inputs = [
      baseRecipe({
        uri: wideImage,
        fit: 'contain',
        placement: { when: { match: whiteMatch }, action: 'skip' }
      }),
      baseRecipe({
        uri: wideImage,
        fit: 'contain',
        layout: { style: 'random', count: 2 },
        placement: { when: { match: whiteMatch }, action: 'retry', maxAttempts: 4 }
      })
    ];
    for (const input of inputs) {
      const { recipe, warnings } = validateRecipe(input);
      expect(warnings).toHaveLength(1);
      expect(warnings[0]?.path).toEqual(['layers', 0, 'designs', 'image', 'fit']);
      expect(warnings[0]?.message).toContain('layers[0].designs.image.fit');
      expect(warnings[0]?.message).toContain('letterbox');
      expect(warnings[0]?.message).toContain('transparent');
      expect(generate(recipe, goldenSeed).items.length).toBeGreaterThan(0);
    }
  });

  it('hints when retry omits maxAttempts', () => {
    const { warnings } = validateRecipe(
      baseRecipe({
        layout: { style: 'random', count: 2 },
        placement: { when: { match: whiteMatch }, action: 'retry' }
      })
    );
    expect(warnings.some((warning) => warning.path.includes('maxAttempts'))).toBe(true);
    expect(warnings.some((warning) => warning.message.includes('default of 4'))).toBe(true);
  });

  it('does not warn when the image fills the frame', () => {
    const placement = { when: { match: whiteMatch }, action: 'skip' as const };
    // Square image on a square canvas: contain leaves no margin.
    expect(validateRecipe(baseRecipe({ fit: 'contain', placement })).warnings).toEqual([]);
    // A wide image is only letterboxed by contain; cover and fill map it edge to edge.
    for (const fit of ['cover', 'fill'] as const) {
      expect(validateRecipe(baseRecipe({ uri: wideImage, fit, placement })).warnings).toEqual([]);
    }
  });
});

describe('placement generation (engine 2.1.0)', () => {
  const skipWhite = { when: { match: whiteMatch }, action: 'skip' as const };

  it('skip drops only the matching items and leaves the rest deep-equal', () => {
    const withPlacement = parseRecipe(baseRecipe({ placement: skipWhite, fill: { basis: 'pixel' } }));
    const placed = generate(withPlacement, goldenSeed);
    const full = generate(withoutPlacement(withPlacement), goldenSeed);
    expect(full.items).toHaveLength(4);
    expect(full.items.map((item) => item.fill)).toEqual(['#ff0000', '#00ff00', '#0000ff', '#ffffff']);
    expect(placed.items).toEqual(full.items.filter((item) => item.fill !== '#ffffff'));
    expect(placed.engineVersion).toBe('2.11.0');
    expect(generate(withPlacement, goldenSeed)).toEqual(placed);
  });

  it('does not move other streams when the condition never matches', () => {
    const never = parseRecipe(
      baseRecipe({
        layout: { style: 'random', count: 12 },
        rotate: { basis: 'random', min: 0, max: 360 },
        placement: {
          when: { match: { type: 'color', color: '#123456', tolerance: 0 } },
          action: 'retry',
          maxAttempts: 8
        }
      })
    );
    const placed = generate(never, goldenSeed);
    const full = generate(withoutPlacement(never), goldenSeed);
    expect(placed.items).toEqual(full.items);
  });

  it('retries from seed:layerN:placement and keeps size, rotation, and non-pixel colour', () => {
    const recipe = parseRecipe(
      baseRecipe({
        layout: { style: 'random', count: 4 },
        rotate: { basis: 'random', min: 0, max: 90 },
        size: { min: 8, max: 18, format: 'percent', basis: 'canvas-width' },
        placement: { when: { match: whiteMatch }, action: 'retry', maxAttempts: 1 }
      })
    );
    const placed = generate(recipe, goldenSeed);
    const full = generate(withoutPlacement(recipe), goldenSeed);
    expect(generate(recipe, goldenSeed)).toEqual(placed);
    const wide = generate(
      parseRecipe(
        baseRecipe({
          layout: { style: 'random', count: 4 },
          rotate: { basis: 'random', min: 0, max: 90 },
          size: { min: 8, max: 18, format: 'percent', basis: 'canvas-width' },
          placement: { when: { match: whiteMatch }, action: 'retry', maxAttempts: 16 }
        })
      ),
      goldenSeed
    );
    expect(
      generate(
        parseRecipe(
          baseRecipe({
            layout: { style: 'random', count: 4 },
            rotate: { basis: 'random', min: 0, max: 90 },
            size: { min: 8, max: 18, format: 'percent', basis: 'canvas-width' },
            placement: { when: { match: whiteMatch }, action: 'retry', maxAttempts: 16 }
          })
        ),
        goldenSeed
      )
    ).toEqual(wide);
    expect(wide.items.length).toBeGreaterThanOrEqual(placed.items.length);

    const stream = createStream(goldenSeed, 0, 'placement');
    const replay: SceneItem[] = [];
    for (const item of full.items) {
      const onWhite = item.x >= 50 && item.y >= 50;
      if (!onWhite) {
        replay.push(item);
        continue;
      }
      let kept: SceneItem | undefined;
      for (let attempt = 0; attempt < 1; attempt += 1) {
        const x = stream.range(0, 100);
        const y = stream.range(0, 100);
        if (!(x >= 50 && y >= 50)) {
          kept = { ...item, x, y };
          break;
        }
      }
      if (kept) replay.push(kept);
    }
    expect(placed.items).toEqual(replay);
    for (const item of placed.items) {
      const source = full.items.find(
        (candidate) => candidate.size === item.size && candidate.rotation === item.rotation
      );
      expect(source).toBeTruthy();
      expect(item.fill).toBe('#c2410c');
      expect(item.lineWidth).toBe(source?.lineWidth);
    }
  });

  it('re-samples a pixel fill at the relocated centre and skips when every retry matches', () => {
    const recipe = parseRecipe(
      baseRecipe({
        layout: { style: 'grid', rows: 2, columns: 2 },
        fill: { basis: 'pixel' },
        placement: { when: { match: whiteMatch }, action: 'skip' }
      })
    );
    expect(generate(recipe, goldenSeed).items.map((item) => item.fill)).toEqual([
      '#ff0000',
      '#00ff00',
      '#0000ff'
    ]);

    const movedInput = {
      layout: { style: 'random', count: 1 },
      fill: { basis: 'pixel' },
      placement: { when: { match: whiteMatch }, action: 'retry' as const, maxAttempts: 16 }
    };
    let relocated = false;
    for (let index = 0; index < 40; index += 1) {
      const seed = `move-${index}`;
      const moved = parseRecipe(baseRecipe({ ...movedInput }));
      const origin = generate(withoutPlacement(moved), seed);
      const source = origin.items[0];
      if (!source || source.x < 50 || source.y < 50) continue;
      const scene = generate(moved, seed);
      expect(scene.items).toHaveLength(1);
      expect(scene.items[0]?.fill).not.toBe('#ffffff');
      expect(scene.items[0]?.fill).not.toBeNull();
      expect(scene.items[0]?.size).toBe(source.size);
      expect(scene.items[0]?.rotation).toBe(source.rotation);
      relocated = true;
      break;
    }
    expect(relocated).toBe(true);

    const blank = rgbaPngDataUri(1, 1, [[255, 255, 255, 255]]);
    const emptied = parseRecipe(
      baseRecipe({
        uri: blank,
        layout: { style: 'random', count: 6 },
        placement: { when: { match: whiteMatch }, action: 'retry', maxAttempts: 16 }
      })
    );
    expect(generate(emptied, goldenSeed).items).toEqual([]);
    expect(generate(emptied, 'other').items).toEqual([]);
  });

  it('keeps contain letterbox samples unmatched when invert is set on pins before 2.4.0', () => {
    const wide = rgbaPngDataUri(2, 1, [
      [255, 0, 0, 255],
      [0, 0, 255, 255]
    ]);
    const kept = parseRecipe(
      baseRecipe({
        uri: wide,
        fit: 'contain',
        layout: { style: 'grid', rows: 2, columns: 2 },
        placement: {
          when: { match: { type: 'color', color: '#ff00ff', tolerance: 0 }, invert: true },
          action: 'skip'
        }
      })
    );
    // Pre-2.4.0: letterbox is no-sample and never matches, even with invert.
    const frozen = generate(kept, goldenSeed, '2.3.0');
    expect(frozen.items.map((item) => ({ x: item.x, y: item.y }))).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 0, y: 100 },
      { x: 100, y: 100 }
    ]);
    // 2.4.0+: letterbox is transparent alpha 0. These four centres sit in the margin, so invert skips them all.
    const scene = generate(kept, goldenSeed);
    expect(scene.engineVersion).toBe(ENGINE_VERSION);
    expect(scene.items).toEqual([]);
    expect(frozen.items.length).toBe(4);

    const half = rgbaPngDataUri(2, 1, [
      [255, 0, 0, 255],
      [255, 255, 255, 255]
    ]);
    const framed = parseRecipe(
      baseRecipe({
        uri: half,
        width: 100,
        height: 100,
        frame: { x: 50, y: 0, width: 50, height: 100, format: 'percent' },
        layout: { style: 'random', count: 5 },
        placement: { when: { match: whiteMatch }, action: 'retry', maxAttempts: 4 }
      })
    );
    expect(generate(framed, goldenSeed).items).toEqual([]);
  });

  it('lets a tessellate layer skip, and older engines reject placement', () => {
    const recipe = parseRecipe(
      baseRecipe({
        layout: { style: 'tessellate', columns: 4 },
        rotate: { basis: 'defined', value: 0 },
        fill: { basis: 'pixel' },
        placement: skipWhite
      })
    );
    const placed = generate(recipe, goldenSeed);
    const full = generate(withoutPlacement(recipe), goldenSeed);
    expect(placed.items.length).toBeLessThan(full.items.length);
    expect(placed.items.every((item) => item.fill !== '#ffffff')).toBe(true);
    for (const pin of historicalPins) {
      expect(() => generate(recipe, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support placement`)
      );
    }
    expect(ENGINE_VERSION).toBe('2.11.0');
    expect(placed.engineVersion).toBe(ENGINE_VERSION);
  });

  it('rejects placement.sample on every pin that supports placement before 2.4.0', () => {
    const recipe = parseRecipe(
      baseRecipe({
        placement: { when: { match: whiteMatch }, action: 'skip', sample: 'centroid' }
      })
    );
    for (const pin of ['2.1.0', '2.2.0', '2.3.0'] as const) {
      expect(() => generate(recipe, goldenSeed, pin)).toThrow(
        new RegExp(`engine ${pin.replaceAll('.', '\\.')} does not support placement sample`)
      );
    }
    expect(generate(recipe, goldenSeed).engineVersion).toBe(ENGINE_VERSION);
  });

  it('sample vertices drops overhanging triangles that centroid would keep', () => {
    // Large triangles on a half-white / half-red fill: centres on red can still overhang into white.
    const half = rgbaPngDataUri(2, 1, [
      [255, 0, 0, 255],
      [255, 255, 255, 255]
    ]);
    const shared = {
      uri: half,
      fit: 'fill' as const,
      width: 100,
      height: 100,
      layout: { style: 'grid' as const, rows: 2, columns: 2 },
      size: { min: 100, max: 100, format: 'percent' as const, basis: 'canvas-width' as const },
      rotate: { basis: 'defined' as const, value: 0 },
      fill: { basis: 'defined' as const, color: '#00aa88' }
    };
    const centroid = generate(
      parseRecipe(
        baseRecipe({
          ...shared,
          placement: { when: { match: whiteMatch }, action: 'skip', sample: 'centroid' }
        })
      ),
      goldenSeed
    );
    const vertices = generate(
      parseRecipe(
        baseRecipe({
          ...shared,
          placement: { when: { match: whiteMatch }, action: 'skip', sample: 'vertices' }
        })
      ),
      goldenSeed
    );
    const all = generate(
      parseRecipe(
        baseRecipe({
          ...shared,
          placement: { when: { match: whiteMatch }, action: 'skip', sample: 'all' }
        })
      ),
      goldenSeed
    );
    expect(centroid.items).toHaveLength(2);
    expect(vertices.items).toHaveLength(0);
    expect(all.items).toHaveLength(0);
  });

  it('treats contain letterbox as transparent alpha 0 so alpha when can skip the margin', () => {
    const wide = rgbaPngDataUri(2, 1, [
      [255, 0, 0, 255],
      [0, 0, 255, 255]
    ]);
    const recipe = parseRecipe(
      baseRecipe({
        uri: wide,
        fit: 'contain',
        layout: { style: 'grid', rows: 2, columns: 2 },
        placement: { when: { alpha: { min: 0, max: 0 } }, action: 'skip' }
      })
    );
    expect(generate(recipe, goldenSeed, '2.3.0').items).toHaveLength(4);
    expect(generate(recipe, goldenSeed).items).toEqual([]);
  });
});

describe('placement fixture goldens', () => {
  for (const name of ['placement-skip-quadrant', 'placement-retry-subject'] as const) {
    it(`${name}: scene JSON, SVG, and PNG for seed golden`, async () => {
      const recipe = parseRecipe(JSON.parse(readFileSync(join(recipesRoot, `${name}.json`), 'utf8')));
      // Pin 2.2.0: placement landed in 2.1.0; scene item ids arrived in 2.2.0.
      const scene = generate(recipe, goldenSeed, '2.2.0');
      expect(scene.engineVersion).toBe('2.2.0');
      const current = generate(recipe, goldenSeed);
      expect(current.engineVersion).toBe(ENGINE_VERSION);
      expect(current.items).toEqual(scene.items);
      expect(renderSvg(current)).toBe(renderSvg(scene));
      expect(scene.items.length).toBeGreaterThan(0);
      if (name === 'placement-skip-quadrant') {
        expect(scene.items).toHaveLength(48);
        expect(scene.items.every((item) => item.fill !== '#ffffff')).toBe(true);
      } else {
        expect(scene.items.length).toBeLessThanOrEqual(80);
        expect(
          scene.items.every((item) => item.x >= 90 && item.x < 270 && item.y >= 90 && item.y < 270)
        ).toBe(true);
      }
      await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
        join('__goldens__', 'v1', `${name}.scene.json`)
      );
      const svg = renderSvg(scene);
      await expect(svg).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.svg`));
      const png = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } })
        .render()
        .asPng();
      await expect(png).toMatchFileSnapshot(join('__goldens__', 'v1', `${name}.png`));
    });
  }

  it('placement-sample-vertices: scene JSON, SVG, and PNG for seed golden', async () => {
    const raw = JSON.parse(readFileSync(join(recipesRoot, 'placement-sample-vertices.json'), 'utf8')) as {
      layers: Array<{ designs: { placement: Record<string, unknown> } }>;
    };
    const recipe = parseRecipe(raw);
    const scene = generate(recipe, goldenSeed, '2.4.0');
    expect(scene.engineVersion).toBe('2.4.0');
    expect(scene.items.length).toBeGreaterThan(0);
    expect(scene.items.length).toBeLessThan(48);
    expect(scene.items.every((item) => item.fill !== '#ffffff')).toBe(true);
    const centroidRaw = structuredClone(raw);
    centroidRaw.layers[0]!.designs.placement = {
      ...centroidRaw.layers[0]!.designs.placement,
      sample: 'centroid'
    };
    const centroid = generate(parseRecipe(centroidRaw), goldenSeed, '2.4.0');
    expect(scene.items.length).toBeLessThan(centroid.items.length);
    const current = generate(recipe, goldenSeed);
    expect({ ...current, engineVersion: '2.4.0' }).toEqual(scene);
    await expect(`${JSON.stringify(scene, null, 2)}\n`).toMatchFileSnapshot(
      join('__goldens__', 'v1', 'placement-sample-vertices.scene.json')
    );
    const svg = renderSvg(scene);
    await expect(svg).toMatchFileSnapshot(join('__goldens__', 'v1', 'placement-sample-vertices.svg'));
    const png = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false } })
      .render()
      .asPng();
    await expect(png).toMatchFileSnapshot(join('__goldens__', 'v1', 'placement-sample-vertices.png'));
  });
});
