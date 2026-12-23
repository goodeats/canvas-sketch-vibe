import type { RegisterTools } from '../server-helpers.js';
import { registerBatch } from './batch.js';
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
import {
  registerGetRollImage,
  registerListRolls,
  registerRoll,
  registerStarRoll,
  registerUpgradeRoll
} from './roll.js';
import { registerSequence } from './sequence.js';

/**
 * Register every MCP tool in the historical `tools/list` order.
 * Group modules own the tool bodies; this assembler keeps the wire contract stable.
 */
export const registerTools: RegisterTools = (server, ctx) => {
  registerListPresets(server, ctx);
  registerValidateRecipe(server, ctx);
  registerDraftRecipe(server, ctx);
  registerTweakRecipe(server, ctx);
  registerRoll(server, ctx);
  registerSequence(server, ctx);
  registerSaveRecipe(server, ctx);
  registerListRecipes(server, ctx);
  registerGetRecipe(server, ctx);
  registerListRolls(server, ctx);
  registerStarRoll(server, ctx);
  registerGetRollImage(server, ctx);
  registerUpgradeRecipe(server, ctx);
  registerUpgradeRoll(server, ctx);
  registerListPalettes(server, ctx);
  registerGetPalette(server, ctx);
  registerSavePalette(server, ctx);
  registerRenamePalette(server, ctx);
  registerDeletePalette(server, ctx);
  registerApplyPalette(server, ctx);
  registerBatch(server, ctx);
  registerFeedback(server, ctx);
};
