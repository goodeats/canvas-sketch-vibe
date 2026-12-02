// Additive optional fields and new basis values whose absence keeps old behavior stay in this file
// (`versioning` skill). Renames, removals, or changed defaults go through schema-v2 + a migration.
// Omitted-field defaults are frozen by fixtures/schemas/v1/applied-defaults.json.
import { z } from 'zod';

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a #rrggbb color');

export const compassDirection = z
  .enum(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])
  .describe(
    'Compass heading for the apex: N=0, NE=45, E=90, SE=135, S=180, SW=225, W=270, NW=315 (degrees clockwise from up). Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE looks like an inverted triangle tilted ~15°). Prefer 15, 30, or 90 for an obvious tilt; pair with a non-symmetric cue for a readable direction.'
  );

/** Degrees clockwise from pointing up, or a compass direction. */
export const rotation = z
  .union([z.number(), compassDirection])
  .describe(
    'Degrees clockwise from pointing up (the apex), or a compass direction (N, NE, … NW). Equilateral triangles have 3-fold symmetry, so only rotation mod 120° is visible and the largest apparent tilt is 30° (NE looks like an inverted triangle tilted ~15°). Prefer 15, 30, or 90 for an obvious tilt; pair with a non-symmetric cue for a readable direction.'
  );

const templateDesign = z.strictObject({
  shape: z.literal('triangle')
});

// Additive optional layout jitter (engine 2.6.0). Absence keeps every earlier
// engine's exact cell placement. Jitter blends each stable cell centre toward a
// seeded random position; only the position changes, never the cell index.
const layoutJitter = z
  .number()
  .finite()
  .min(0)
  .max(1)
  .describe(
    'Optional seeded position jitter for a structured layout (engine 2.6.0). 0 (or omitted) is exactly the stable cell centre; 1 blends fully toward a random position inside the layer frame. Values between blend linearly. The cell index stays the same for triangle N. Jitter draws from seed:layerN:position only when it is greater than 0. Older pins reject jitter.'
  );

const layoutDesign = z.discriminatedUnion('style', [
  z.strictObject({
    style: z.literal('random'),
    count: z.int().min(1).max(200_000)
  }),
  z
    .strictObject({
      style: z.literal('grid'),
      rows: z.int().min(2).max(1000),
      columns: z.int().min(2).max(1000),
      jitter: layoutJitter.optional()
    })
    .describe(
      'Rows × columns stable cells. Triangle index N maps to cell N (row-major, cell centres on the frame edges), so N stays put across frames and, at jitter 0, across seeds. Optional jitter (engine 2.6.0) blends each cell centre toward a seeded random point without changing N.'
    ),
  z
    .strictObject({
      style: z.literal('tessellate'),
      columns: z.int().min(2).max(1000),
      jitter: layoutJitter.optional()
    })
    .describe(
      'Edge-to-edge tessellation: an edge-sharing mesh of alternating up/down equilateral triangles filling the layer frame (engine 1.5.0+). Side s = 2 × frame width / columns; rows = ceil(frame height / (s·√3/2)); (columns + 1) × rows items, at most 200000. Triangle index N maps to a stable mesh cell across frames and, at jitter 0, across seeds. Fixes side and rotation: size is ignored and rotate must be omitted or {basis:"defined", value:0}. Optional jitter (engine 2.6.0) moves the centre, not the cell index.'
    )
]);

const sizeDesign = z
  .strictObject({
    min: z.number().positive(),
    max: z.number().positive(),
    format: z.enum(['percent', 'pixel']).default('percent'),
    basis: z.enum(['canvas-width', 'canvas-height']).default('canvas-width')
  })
  .refine((size) => size.max >= size.min, { message: 'max must be >= min', path: ['max'] })
  .describe(
    'Triangle side length range. Required and validated for every layout, but ignored under layout "tessellate", where the lattice fixes every side.'
  );

// Additive basis on schemaVersion 1. Absence keeps every previous color basis.
// `range` is engine 1.7.0. A schemaVersion bump would be required only if an existing
// basis stopped parsing or changed meaning; if review disagrees, fall back to schema-v2
// plus an identity migration. Engines 1.0.0–1.6.0 throw on this basis.
const rangeColorDesign = z
  .strictObject({
    basis: z.literal('range'),
    from: hexColor,
    to: hexColor
  })
  .describe(
    "Per-triangle color on the OKLCH segment from `from` to `to` (engine 1.7.0). t is uniform on [0, 1) from seed:layerN:fill or seed:layerN:stroke, and that draw happens only when this basis is used. Hue takes the short arc; an endpoint with chroma below 1e-4 uses the other endpoint's hue. Gamut: linear sRGB clip to [0, 1], then nearest 8-bit lowercase hex. t=0 is `from` and t=1 is `to`. Equal endpoints stay that color. Engines before 1.7.0 reject this basis."
  );

const sharedColorDesigns = [
  z.strictObject({ basis: z.literal('none') }),
  z.strictObject({ basis: z.literal('defined'), color: hexColor }),
  z.strictObject({ basis: z.literal('random') }),
  z.strictObject({ basis: z.literal('palette-selected') }),
  z.strictObject({ basis: z.literal('palette-random') }),
  z.strictObject({ basis: z.literal('palette-loop') }),
  z.strictObject({ basis: z.literal('palette-loop-reverse') }),
  z.strictObject({ basis: z.literal('pixel') }),
  rangeColorDesign
] as const;

const colorDesign = z.discriminatedUnion('basis', sharedColorDesigns);

const fillDesign = z.discriminatedUnion('basis', [
  ...sharedColorDesigns,
  z
    .strictObject({
      basis: z.literal('match-stroke'),
      colors: z.array(hexColor).min(1)
    })
    .describe(
      'Fill with this triangle\'s sampled stroke and draw no fill t. Discrete strokes fill only when the hex is in colors (case-insensitive), else none. A stroke basis "range" is copied for every triangle (engine 2.0.0); interpolated hexes are not members of colors. Engine 1.7.0 applied the colors list to range strokes and left those interiors unfilled. Engine 1.0.0 rejects this basis.'
    )
]);

const lineWidthRange = z
  .strictObject({
    min: z.number().finite().min(0),
    max: z.number().finite().min(0)
  })
  .refine((width) => width.max >= width.min, { message: 'max must be >= min', path: ['max'] });

// Additive union on schemaVersion 1: a number keeps the previous fixed width (and the omitted default).
// `{ min, max }` is engine 1.6.0. A schemaVersion bump would be required only if the number form
// stopped parsing or changed meaning; if review disagrees, fall back to schema-v2 plus an identity migration.
const lineDesign = z
  .strictObject({
    width: z.union([z.number().finite().min(0), lineWidthRange]),
    format: z.enum(['percent', 'pixel']).default('pixel'),
    basis: z.enum(['size', 'canvas-width', 'canvas-height']).default('size')
  })
  .describe(
    "Outline width (engine 1.6.0+ accepts a per-triangle range). width is a finite number >= 0, or {min, max} with finite min >= 0 and max >= min, sampled uniformly per triangle on seed:layerN:line. format is pixel (default) or percent. basis is size (default; percent of that triangle's sampled side), canvas-width, or canvas-height. A fixed number draws no line-stream value. {min, max} with min === max matches that fixed number. Engines before 1.6.0 accept only a fixed number."
  );

const rotationValues = z.array(rotation).min(1);

const rotateDesign = z.discriminatedUnion('basis', [
  z.strictObject({ basis: z.literal('defined'), value: rotation }),
  z.strictObject({
    basis: z.literal('random'),
    min: z.number().default(0),
    max: z.number().default(360)
  }),
  z.strictObject({ basis: z.literal('values-random'), values: rotationValues }),
  z.strictObject({ basis: z.literal('values-loop'), values: rotationValues }),
  z.strictObject({ basis: z.literal('values-loop-reverse'), values: rotationValues })
]);

const PNG_DATA_URI_PREFIX = 'data:image/png;base64,';
const PNG_BASE64_PAYLOAD = /^[A-Za-z0-9+/]+={0,2}$/;
/** Decoded PNG byte cap (PAT-118 / engine 2.3.0+). */
const MAX_PNG_DECODED_BYTES = 512 * 1024;
/** `ceil(MAX_PNG_DECODED_BYTES / 3) * 4` — reject huge strings before decode. */
const MAX_PNG_BASE64_CHARS = 699_052;

/** Decoded length without allocating: floor(len·3/4) − trailing `=` padding. */
function decodedPngByteLength(base64: string): number {
  const len = base64.length;
  let padding = 0;
  if (len >= 1 && base64.charAt(len - 1) === '=') padding += 1;
  if (len >= 2 && base64.charAt(len - 2) === '=') padding += 1;
  return Math.floor((len * 3) / 4) - padding;
}

// One issue per failure: a wrong prefix otherwise re-fails the base64 check and reports a
// misleading "must be standard base64" for an otherwise valid JPEG/WebP payload (PAT-119).
const pngDataUri = z.string().superRefine((uri, ctx) => {
  if (!uri.startsWith(PNG_DATA_URI_PREFIX)) {
    ctx.addIssue({
      code: 'custom',
      message:
        'expected a PNG data URI (data:image/png;base64,...); only PNG is supported in v1, convert JPEG or WebP to PNG'
    });
    return;
  }
  const payload = uri.slice(PNG_DATA_URI_PREFIX.length);
  if (!PNG_BASE64_PAYLOAD.test(payload)) {
    ctx.addIssue({ code: 'custom', message: 'PNG data URI must be standard base64' });
    return;
  }
  if (payload.length > MAX_PNG_BASE64_CHARS) {
    ctx.addIssue({
      code: 'custom',
      message: `PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes (512 KiB) decoded; got ${decodedPngByteLength(payload)}`
    });
    return;
  }
  const decoded = decodedPngByteLength(payload);
  if (decoded > MAX_PNG_DECODED_BYTES) {
    ctx.addIssue({
      code: 'custom',
      message: `PNG must be at most ${MAX_PNG_DECODED_BYTES} bytes (512 KiB) decoded; got ${decoded}`
    });
  }
});

const imageDesign = z
  .strictObject({
    source: z.strictObject({
      type: z.literal('data-uri'),
      uri: pngDataUri
    }),
    fit: z.enum(['cover', 'contain', 'fill']).default('cover')
  })
  .describe(
    'Embedded PNG for pixel fill/stroke, placement, and tone. uri is data:image/png;base64,…; ≤ 512 KiB decoded (engine 2.3.0+; older pins still cap base64 character length at 524288), ≤ 1024×1024 px, non-interlaced. fit is cover (default), contain, or fill over the full canvas.'
  );

const pixelChannel = z.enum(['luminance', 'hsl-h', 'hsl-s', 'hsl-l', 'oklch-l', 'oklch-c', 'oklch-h']);

const channelBounds: Record<z.infer<typeof pixelChannel>, { min: number; max: number; hue: boolean }> = {
  luminance: { min: 0, max: 1, hue: false },
  'hsl-h': { min: 0, max: 360, hue: true },
  'hsl-s': { min: 0, max: 1, hue: false },
  'hsl-l': { min: 0, max: 1, hue: false },
  'oklch-l': { min: 0, max: 1, hue: false },
  'oklch-c': { min: 0, max: 0.5, hue: false },
  'oklch-h': { min: 0, max: 360, hue: true }
};

const colorMatch = z.strictObject({
  type: z.literal('color'),
  color: hexColor,
  tolerance: z.number().finite().min(0).max(1)
});

const channelMatch = z
  .strictObject({
    type: z.literal('channel'),
    channel: pixelChannel,
    min: z.number().finite(),
    max: z.number().finite()
  })
  .superRefine((value, ctx) => {
    const bounds = channelBounds[value.channel];
    if (value.min < bounds.min || value.min > bounds.max) {
      ctx.addIssue({
        code: 'custom',
        path: ['min'],
        message: `${value.channel} min must be between ${bounds.min} and ${bounds.max}`
      });
    }
    if (value.max < bounds.min || value.max > bounds.max) {
      ctx.addIssue({
        code: 'custom',
        path: ['max'],
        message: `${value.channel} max must be between ${bounds.min} and ${bounds.max}`
      });
    }
    if (!bounds.hue && value.min > value.max) {
      ctx.addIssue({
        code: 'custom',
        path: ['max'],
        message: 'max must be >= min'
      });
    }
  });

const pixelAlpha = z
  .strictObject({
    min: z.int().min(0).max(255),
    max: z
      .int({ error: (issue) => (issue.input === undefined ? 'max is required' : undefined) })
      .min(0)
      .max(255)
  })
  .refine((alpha) => alpha.max >= alpha.min, { path: ['max'], message: 'max must be >= min' });

/**
 * Shared pixel-condition grammar (PAT-116). PAT-117 reuses this schema verbatim.
 * At least one of `match` or `alpha` is required. `invert` defaults to false.
 */
export const pixelCondition = z
  .strictObject({
    match: z.discriminatedUnion('type', [colorMatch, channelMatch]).optional(),
    alpha: pixelAlpha.optional(),
    invert: z
      .boolean()
      .default(false)
      .describe(
        'Default false. The condition describes the pixels to avoid; invert: true flips it, so the triangle matches the described pixels instead.'
      )
  })
  .superRefine((value, ctx) => {
    if (value.match === undefined && value.alpha === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'condition requires match or alpha'
      });
    }
  })
  .describe(
    'Pixel condition (engine 2.1.0). The condition describes the pixels to avoid: the engine skips or retries a triangle while it matches. match is a #rrggbb color within OKLab ΔE tolerance 0..1, or a channel range. Channels: luminance, hsl-h, hsl-s, hsl-l, oklch-l, oklch-c, oklch-h. Hue channels (hsl-h, oklch-h) wrap when min > max (330..30); 0 and 360 are the same hue. alpha is an inclusive 0..255 range. Omitted alpha rejects pixels with alpha < 128. invert: true flips it, so the triangle matches the described pixels instead (default false). Engines before 2.4.0: a contain sample outside the image is no-sample and never matches. Engine 2.4.0+: outside the image is transparent (alpha 0).'
  );

export type PixelCondition = z.output<typeof pixelCondition>;

const placementSample = z
  .enum(['centroid', 'vertices', 'all'])
  .describe(
    'Which points of the equilateral triangle must stay outside the avoided pixels (engine 2.4.0). centroid (default when omitted) samples the centre only. vertices samples the three corners. all samples the centre and the three corners. A triangle matches when any sampled point matches when. Engines before 2.4.0 reject sample.'
  );

const placementDesign = z
  .strictObject({
    when: pixelCondition,
    action: z.enum(['skip', 'retry']),
    maxAttempts: z.int().min(1).max(16).optional(),
    sample: placementSample.optional()
  })
  .superRefine((placement, ctx) => {
    if (placement.maxAttempts !== undefined && placement.action !== 'retry') {
      ctx.addIssue({
        code: 'custom',
        path: ['maxAttempts'],
        message: 'maxAttempts is only valid with action "retry"'
      });
    }
  })
  .describe(
    'Where triangles may land, from designs.image (engine 2.1.0). when describes the pixels to avoid (retry or skip while it matches); invert: true flips it. Sampled over the full canvas with the image fit. Default sample is the triangle centre; engine 2.4.0 adds sample "vertices" or "all" so the whole triangle must sit outside the avoided pixels. skip drops a match. retry draws a new position inside the layer frame from seed:layerN:placement, up to maxAttempts (default 4, only with retry, 1..16), and skips the triangle if every attempt matches. Subjects that cover about half the frame often need maxAttempts 8–16. Other random draws still happen. Requires designs.image. retry requires layout "random". Engines before 2.1.0 reject placement; engines before 2.4.0 reject sample.'
  );

const toneTarget = z.enum(['fill', 'stroke']);

// Additive optional `designs.fields` (engine 2.5.0). Each field samples a scalar at
// a triangle's normalized (x, y) and modulates one design target. Absence keeps every
// earlier engine's output byte-identical. The engine-pin gate lives in
// `parse-recipe.ts` (`ENGINE_FEATURE_GATES` / `assertEngineFeatureGates`), not inside a frozen engine file.
const fieldTarget = z.enum(['size', 'rotation', 'colour', 'density']);

const fieldRange = z
  .strictObject({
    min: z.number().finite(),
    max: z.number().finite()
  })
  .refine((range) => range.max >= range.min, { message: 'max must be >= min', path: ['max'] });

const fieldBase = {
  target: fieldTarget,
  range: fieldRange
} as const;

const noiseField = z
  .strictObject({
    type: z.literal('noise'),
    ...fieldBase,
    scale: z.number().finite().positive().max(1000),
    octaves: z.int().min(1).max(8)
  })
  .describe(
    'Seeded fractal value noise (engine 2.5.0). scale is the noise frequency in normalized canvas units (0..1 spans one cell at scale 1); octaves is 1..8, each step doubling frequency and halving amplitude. The result is normalized to [0, 1] before range maps it.'
  );

const radialField = z
  .strictObject({
    type: z.literal('radial'),
    ...fieldBase,
    centre: z
      .strictObject({
        x: z.number().finite().min(0).max(1).default(0.5),
        y: z.number().finite().min(0).max(1).default(0.5)
      })
      .default({ x: 0.5, y: 0.5 })
  })
  .describe(
    'Distance from centre in normalized canvas coordinates, divided by the farthest canvas corner and clamped to [0, 1] (engine 2.5.0). centre defaults to the canvas middle.'
  );

const linearField = z
  .strictObject({
    type: z.literal('linear'),
    ...fieldBase,
    angle: z.number().finite()
  })
  .describe(
    'Position along a direction: 0 at the lower edge and 1 at the upper edge for angle 0, increasing clockwise from pointing up like designs.rotate (engine 2.5.0). The projection is normalized over the canvas so the result is always [0, 1]. angle 180 ramps downward; angle 90 ramps left to right.'
  );

const waveField = z
  .strictObject({
    type: z.literal('wave'),
    ...fieldBase,
    angle: z.number().finite(),
    frequency: z.number().finite().positive().max(100).default(1),
    phase: z.number().finite().min(0).max(1).default(0)
  })
  .describe(
    'Sine wave along the linear field direction (engine 2.5.0): 0.5 + 0.5·sin(2π(frequency·t + phase)), where t is the normalized linear position. frequency is cycles across that span (default 1); phase is a fraction of a cycle in 0..1 (default 0). The result is always [0, 1].'
  );

const fieldDesign = z.discriminatedUnion('type', [noiseField, radialField, linearField, waveField]);

export type FieldDesign = z.output<typeof fieldDesign>;
export type FieldTarget = FieldDesign['target'];

const toneDesign = z
  .strictObject({
    when: pixelCondition,
    targets: z.array(toneTarget).min(1).default(['fill']),
    mode: z.enum(['shift', 'proportional']).default('shift'),
    amount: z.number()
  })
  .superRefine((tone, ctx) => {
    if (new Set(tone.targets).size !== tone.targets.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['targets'],
        message: 'targets must be unique'
      });
    }
    if (!Number.isFinite(tone.amount) || tone.amount < -1 || tone.amount > 1 || tone.amount === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'amount must be a finite non-zero number between -1 and 1'
      });
    }
  })
  .describe(
    'Pixel-conditional lightness shift on fill and/or stroke (engine 2.3.0). when reuses the placement PixelCondition, sampled at the triangle centre after colours resolve and after placement. mode shift adds amount to OKLCH L; proportional adds amount·Lp where Lp is the sampled pixel OKLCH L. amount is finite, non-zero, -1..1. targets defaults to ["fill"]. null colours stay null. No RNG. Requires designs.image. Engines before 2.3.0 reject tone.'
  );

const designs = z
  .strictObject({
    template: templateDesign.default({ shape: 'triangle' }),
    layout: layoutDesign,
    size: sizeDesign,
    palette: z.array(hexColor).min(1),
    fill: fillDesign,
    stroke: colorDesign.default({ basis: 'none' }),
    line: lineDesign.default({ width: 1, format: 'pixel', basis: 'size' }),
    rotate: rotateDesign.default({ basis: 'defined', value: 0 }),
    image: imageDesign.optional(),
    placement: placementDesign.optional(),
    tone: toneDesign.optional(),
    fields: z.array(fieldDesign).min(1).max(8).optional()
  })
  .superRefine((value, ctx) => {
    const needsImage = value.fill.basis === 'pixel' || value.stroke.basis === 'pixel';
    if (needsImage && value.image === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'fill or stroke basis "pixel" requires designs.image'
      });
    }
    if (value.placement !== undefined && value.image === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'placement requires designs.image'
      });
    }
    if (value.tone !== undefined && value.image === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'tone requires designs.image'
      });
    }
    if (value.placement?.action === 'retry' && value.layout.style !== 'random') {
      ctx.addIssue({
        code: 'custom',
        path: ['placement', 'action'],
        message: 'placement action "retry" requires layout "random"'
      });
    }
    if (value.fields !== undefined) {
      const targets = value.fields.map((field) => field.target);
      if (new Set(targets).size !== targets.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['fields'],
          message: 'field targets must be unique'
        });
      }
    }
    const fixedRotation = value.rotate.basis === 'defined' && value.rotate.value === 0;
    if (value.layout.style === 'tessellate' && !fixedRotation) {
      ctx.addIssue({
        code: 'custom',
        path: ['rotate'],
        message: 'layout "tessellate" fixes rotation; omit rotate or use {basis:"defined", value:0}'
      });
    }
  });

export const layerBlend = z.enum(['normal', 'multiply', 'screen']);

const layoutFrame = z
  .strictObject({
    x: z.number().finite().default(0),
    y: z.number().finite().default(0),
    width: z.number().finite().positive().default(100),
    height: z.number().finite().positive().default(100),
    format: z.enum(['percent', 'pixel']).default('percent')
  })
  .refine((frame) => frame.format === 'pixel' || (frame.x >= -1000 && frame.x <= 1000), {
    path: ['x'],
    message: 'percent frame x must be between -1000 and 1000'
  })
  .refine((frame) => frame.format === 'pixel' || (frame.y >= -1000 && frame.y <= 1000), {
    path: ['y'],
    message: 'percent frame y must be between -1000 and 1000'
  })
  .refine((frame) => frame.format === 'pixel' || frame.width <= 1000, {
    path: ['width'],
    message: 'percent frame width must be at most 1000'
  })
  .refine((frame) => frame.format === 'pixel' || frame.height <= 1000, {
    path: ['height'],
    message: 'percent frame height must be at most 1000'
  })
  .refine((frame) => frame.format === 'percent' || (frame.x >= -200_000 && frame.x <= 200_000), {
    path: ['x'],
    message: 'pixel frame x must be between -200000 and 200000'
  })
  .refine((frame) => frame.format === 'percent' || (frame.y >= -200_000 && frame.y <= 200_000), {
    path: ['y'],
    message: 'pixel frame y must be between -200000 and 200000'
  })
  .refine((frame) => frame.format === 'percent' || frame.width <= 200_000, {
    path: ['width'],
    message: 'pixel frame width must be at most 200000'
  })
  .refine((frame) => frame.format === 'percent' || frame.height <= 200_000, {
    path: ['height'],
    message: 'pixel frame height must be at most 200000'
  });

const layer = z.strictObject({
  name: z.string().min(1).optional(),
  opacity: z.number().finite().min(0).max(1).optional(),
  blend: layerBlend.optional(),
  frame: layoutFrame.optional(),
  designs
});

const lockTrait = z.enum(['position', 'size', 'rotation', 'fill', 'stroke', 'line']);

const baseSceneItem = z.strictObject({
  shape: z.literal('triangle'),
  layer: z.int().min(0),
  id: z.string().min(1),
  x: z.number().finite(),
  y: z.number().finite(),
  size: z.number().finite(),
  rotation: z.number().finite(),
  fill: z.union([hexColor, z.null()]),
  stroke: z.union([hexColor, z.null()]),
  lineWidth: z.number().finite().min(0)
});

const baseSceneLayer = z.strictObject({
  index: z.int().min(0),
  name: z.string().min(1).optional(),
  opacity: z.number().finite().min(0).max(1),
  blend: layerBlend
});

const baseScene = z.strictObject({
  sceneVersion: z.int().min(1),
  engineVersion: z.string().min(1),
  schemaVersion: z.int().min(1),
  seed: z.string().min(1),
  canvas: z.strictObject({
    width: z.int().min(1).max(20_000),
    height: z.int().min(1).max(20_000),
    background: hexColor
  }),
  layers: z.array(baseSceneLayer).optional(),
  items: z.array(baseSceneItem)
});

/**
 * Start generate from a previous resolved scene and pin chosen traits (engine 2.2.0).
 * Absent `base` keeps every earlier engine's output. Engines before 2.2.0 reject this field.
 * Match by item `id` / layer+index slot; extras in the base are dropped; slots beyond the
 * base generate fresh. Optional `ids` locks only that subset.
 */
const recipeBase = z
  .strictObject({
    scene: baseScene,
    lock: z.array(lockTrait).min(1),
    ids: z.array(z.string().min(1)).optional()
  })
  .describe(
    'Inline resolved scene used as a generate base (engine 2.2.0). lock lists traits to copy per matched item (position, size, rotation, fill, stroke, line). Unlocked traits draw as usual, including pixel sampling from a new designs.image. Optional ids limits locking to those base item ids; other slots generate fresh. Engines before 2.2.0 reject base.'
  );

export const recipeV1 = z.strictObject({
  schemaVersion: z.literal(1),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  canvas: z.strictObject({
    width: z.int().min(1).max(20_000),
    height: z.int().min(1).max(20_000),
    background: hexColor
  }),
  layers: z.array(layer).min(1).max(8, 'schemaVersion 1 supports at most 8 layers'),
  base: recipeBase.optional()
});

export type RecipeV1Input = z.input<typeof recipeV1>;
export type RecipeV1 = z.output<typeof recipeV1>;
