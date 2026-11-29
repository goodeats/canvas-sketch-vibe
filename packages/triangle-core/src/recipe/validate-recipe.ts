import { decodePngDataUri } from '../image/png-data-uri.js';
import { assertItemBudget, parseRecipe, type Recipe } from './parse-recipe.js';

/** A non-fatal footgun found by {@link validateRecipe}. The recipe still parses and generates. */
export interface RecipeWarning {
  /** Path to the field to change, in the same form as `RecipeError.issues[].path`. */
  path: Array<string | number>;
  message: string;
}

export interface RecipeValidation {
  recipe: Recipe;
  warnings: RecipeWarning[];
}

/**
 * Footguns the schema cannot reject without breaking valid art: contain letterboxing under
 * placement, and a low default maxAttempts on retry.
 */
export function recipeWarnings(recipe: Recipe): RecipeWarning[] {
  const warnings: RecipeWarning[] = [];
  for (const [index, layer] of recipe.layers.entries()) {
    const { image, placement } = layer.designs;
    if (placement === undefined) continue;
    if (image !== undefined && image.fit === 'contain') {
      const { width, height } = decodePngDataUri(image.source.uri);
      if (width * recipe.canvas.height !== height * recipe.canvas.width) {
        warnings.push({
          path: ['layers', index, 'designs', 'image', 'fit'],
          message: `layers[${index}].designs.image.fit: contain letterboxes a ${width}×${height} image on a ${recipe.canvas.width}×${recipe.canvas.height} canvas. Engines before 2.4.0 treat margin samples as no-sample (they never match), so triangles can land in the letterbox. Engine 2.4.0+ samples the margin as transparent (alpha 0), so an alpha condition can catch it; a color-only when still may not. Use fit "cover" or "fill", an image with the canvas aspect ratio, or when.alpha that includes 0.`
        });
      }
    }
    if (placement.action === 'retry' && placement.maxAttempts === undefined) {
      warnings.push({
        path: ['layers', index, 'designs', 'placement', 'maxAttempts'],
        message: `layers[${index}].designs.placement.maxAttempts: omitted, so retry uses the default of 4. Subjects that cover about half the frame often drop triangles at 4; demos that filled the silhouette used 16 (the schema max). Set maxAttempts explicitly (8–16) when you need denser coverage.`
      });
    }
  }
  return warnings;
}

/** Parse and budget-check a recipe, then collect warnings. Errors still throw `RecipeError`. */
export function validateRecipe(input: unknown): RecipeValidation {
  const recipe = parseRecipe(input);
  assertItemBudget(recipe);
  return { recipe, warnings: recipeWarnings(recipe) };
}
