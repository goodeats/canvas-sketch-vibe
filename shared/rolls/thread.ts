import { RollFeedInputError } from './feed.js';

export type RerollEngine = 'same' | 'current';

/** One node in a roll thread. Children are newest-first. */
export interface RollThreadNode {
  id: string;
  recipe: string;
  revision: number;
  seed: string;
  engineVersion: string;
  parentRollId: string | null;
  createdAt: string;
  summary: string | null;
  children: RollThreadNode[];
}

/** Lineage around one roll. Ancestors run from the root to the parent. */
export interface RollThread {
  rootId: string;
  ancestors: RollThreadNode[];
  roll: RollThreadNode;
  children: RollThreadNode[];
}

/** Default engine is "same" (parent pin, new seed). "current" pins the child to this build. */
export function parseRerollBody(body: unknown): { engine: RerollEngine } {
  if (body === null || body === undefined) return { engine: 'same' };
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw new RollFeedInputError('Expected JSON { engine: "same" | "current" }.');
  }
  const engine = (body as { engine?: unknown }).engine;
  if (engine === undefined) return { engine: 'same' };
  if (engine !== 'same' && engine !== 'current') {
    throw new RollFeedInputError('engine must be "same" or "current".');
  }
  return { engine };
}
