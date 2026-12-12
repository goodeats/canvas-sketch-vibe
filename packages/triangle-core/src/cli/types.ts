import type { AppStore } from '../../../../server/persistence/index.js';

/** Lazy store opener bound to the program's `--db` option. */
export type GetStore = () => AppStore;
