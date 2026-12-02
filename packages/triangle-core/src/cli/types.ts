import type { RecipeStore } from '../store/index.js';

/** Lazy store opener bound to the program's `--db` option. */
export type GetStore = () => RecipeStore;
