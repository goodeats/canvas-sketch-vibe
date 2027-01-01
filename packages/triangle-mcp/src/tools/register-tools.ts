import type { Scope } from '../../../../shared/mcp-grants.js';
import type { RegisterTools } from '../server-helpers.js';
import { registerBatch, registerListBatches } from './batch.js';
import { registerDraftRecipe, registerTweakRecipe } from './draft-recipe.js';
import { registerFeedback } from './feedback.js';
import {
  registerApplyPalette,
  registerDeletePalette,
  registerGetPalette,
  registerListPalettes,
  registerRenamePalette,
  registerSavePalette
} from './palette.js';
import {
  registerGetRecipe,
  registerListPresets,
  registerListRecipes,
  registerSaveRecipe,
  registerUpgradeRecipe,
  registerValidateRecipe
} from './recipe.js';
import { registerRetileGif } from './retile-gif.js';
import {
  registerGetRollImage,
  registerListRolls,
  registerRoll,
  registerStarRoll,
  registerUpgradeRoll
} from './roll.js';
import { registerSequence } from './sequence.js';
import { editStyles, readStyles } from './style.js';

/**
 * Register every MCP tool in the historical `tools/list` order.
 * Group modules own the tool bodies; this assembler keeps the wire contract stable.
 */
export function registerTools(
  server: Parameters<RegisterTools>[0],
  ctx: Parameters<RegisterTools>[1],
  scopes?: readonly Scope[]
) {
  // Omitted scopes are reserved for stdio and the legacy operator secret.
  function allow(scope: Scope, register: RegisterTools) {
    if (!scopes || scopes.includes(scope)) register(server, ctx);
  }
  allow('read', registerListPresets);
  allow('read', registerValidateRecipe);
  allow('generate', registerDraftRecipe);
  allow('generate', registerTweakRecipe);
  allow('generate', registerRoll);
  allow('generate', registerSequence);
  allow('generate', registerRetileGif);
  allow('edit', registerSaveRecipe);
  allow('read', registerListRecipes);
  allow('read', registerGetRecipe);
  allow('read', registerListRolls);
  allow('edit', registerStarRoll);
  allow('read', registerGetRollImage);
  allow('edit', registerUpgradeRecipe);
  allow('edit', registerUpgradeRoll);
  allow('read', registerListPalettes);
  allow('read', registerGetPalette);
  allow('edit', registerSavePalette);
  allow('edit', registerRenamePalette);
  allow('delete', registerDeletePalette);
  allow('edit', registerApplyPalette);
  allow('read', readStyles);
  allow('edit', editStyles);
  allow('batch', registerBatch);
  allow('read', registerListBatches);
  if (!scopes) registerFeedback(server, ctx);
}
