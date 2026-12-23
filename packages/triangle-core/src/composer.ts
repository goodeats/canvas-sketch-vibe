import { z } from 'zod';
import { assertEngineFeatureGates, parseRecipe } from './recipe/parse-recipe.js';
import { layoutDesign } from './recipe/schema-layout.js';
import { hexColor, type RecipeV1Input, recipeV1 } from './recipe/schema-v1.js';

// Experimental source-only API. Keep the target fixed across engine releases.
export const COMPOSER_ENGINE_VERSION = '2.19.0';

export const composerSchema = z.strictObject({
  canvas: recipeV1.shape.canvas,
  palette: z.array(hexColor).min(1),
  layers: z
    .array(
      z.strictObject({
        layout: layoutDesign,
        paint: z.enum(['solid', 'outline']).default('solid'),
        opacity: z.number().min(0).max(1).optional()
      })
    )
    .min(1)
    .max(8)
});

export type Composer = z.input<typeof composerSchema>;

export function compileComposerToRecipe(input: unknown) {
  const { canvas, palette, layers } = composerSchema.parse(input);
  const recipe = parseRecipe({
    schemaVersion: 1,
    canvas,
    layers: layers.map(({ layout, paint, opacity }) => ({
      ...(opacity === undefined ? {} : { opacity }),
      designs: {
        layout,
        palette,
        // Mesh layouts require a size entry but compute their own side lengths.
        size:
          layout.style === 'grid'
            ? { min: 80 / layout.columns, max: 80 / layout.columns }
            : { min: 2, max: 8 },
        fill: { basis: paint === 'solid' ? 'palette-random' : 'none' },
        stroke: { basis: paint === 'outline' ? 'palette-random' : 'none' },
        rotate: layout.style === 'random' ? { basis: 'random' } : { basis: 'defined', value: 0 }
      }
    }))
  } satisfies RecipeV1Input);
  assertEngineFeatureGates(recipe, COMPOSER_ENGINE_VERSION);
  return recipe;
}
