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
 * Footguns the schema cannot reject without breaking valid art. Today: placement samples the
 * image over the full canvas, so a `contain` fit whose aspect ratio differs from the canvas
 * leaves letterbox margins where no sample matches and triangles can land in the letterbox.
 */
export function recipeWarnings(recipe: Recipe): RecipeWarning[] {
  const warnings: RecipeWarning[] = [];
  for (const [index, layer] of recipe.layers.entries()) {
    const { image, placement } = layer.designs;
    if (placement === undefined || image === undefined || image.fit !== 'contain') continue;
    const { width, height } = decodePngDataUri(image.source.uri);
    if (width * recipe.canvas.height === height * recipe.canvas.width) continue;
    warnings.push({
      path: ['layers', index, 'designs', 'image', 'fit'],
      message: `layers[${index}].designs.image.fit: contain letterboxes a ${width}×${height} image on a ${recipe.canvas.width}×${recipe.canvas.height} canvas. Placement samples in the margin outside the image never match the condition, so triangles can land in the letterbox. Use fit "cover" or "fill", or an image with the canvas aspect ratio.`
    });
  }
  return warnings;
}

/** Parse and budget-check a recipe, then collect warnings. Errors still throw `RecipeError`. */
export function validateRecipe(input: unknown): RecipeValidation {
  const recipe = parseRecipe(input);
  assertItemBudget(recipe);
  return { recipe, warnings: recipeWarnings(recipe) };
}
