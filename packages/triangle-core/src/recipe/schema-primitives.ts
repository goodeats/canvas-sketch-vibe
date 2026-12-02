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
