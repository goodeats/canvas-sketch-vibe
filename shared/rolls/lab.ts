import { RollFeedInputError, type StoredRecipeOption } from './feed.js';

/** A fixture the lab loader lists. The recipe JSON is loaded only when that preset is opened. */
export interface LabPresetOption {
  name: string;
  description: string | null;
}

export type LabSourceKind = 'roll' | 'recipe' | 'preset';

/** The working document Lab opens with. `recipe` is stored JSON, not a parsed copy with defaults filled in. */
export interface LabSource {
  kind: LabSourceKind;
  recipe: unknown;
  seed: string;
  engineVersion: string;
  /** Set when the document was opened from a roll. Further saves parent to this id. */
  parentRollId: string | null;
  name: string;
}

/** One stored still in the thread Lab opened. Frames are never re-rendered for playback. */
export interface LabThreadFrame {
  id: string;
  seed: string;
  canvasWidth: number;
  canvasHeight: number;
}

export interface LabOpen {
  presets: LabPresetOption[];
  recipes: StoredRecipeOption[];
  source: LabSource | null;
  /** Ancestors from the root, then the focused roll and its replies; empty otherwise. */
  threadFrames?: LabThreadFrame[];
  error: string | null;
}

export interface LabIssue {
  path: string;
  message: string;
}

/** Body of `POST /api/rolls`. The server parses and re-validates `recipe`. */
export interface CreateRollBody {
  recipe: unknown;
  seed: string;
  engineVersion: string;
  parentRollId?: string;
  name?: string;
}

export function parseCreateRollBody(body: unknown): CreateRollBody {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new RollFeedInputError('Expected JSON { recipe, seed, engineVersion }.');
  }
  const record = body as Record<string, unknown>;
  if (
    !('recipe' in record) ||
    typeof record.seed !== 'string' ||
    record.seed === '' ||
    typeof record.engineVersion !== 'string' ||
    record.engineVersion.trim() === ''
  ) {
    throw new RollFeedInputError('Expected JSON { recipe, seed, engineVersion }.');
  }
  const parsed: CreateRollBody = {
    recipe: record.recipe,
    seed: record.seed,
    engineVersion: record.engineVersion
  };
  if (record.parentRollId !== undefined && record.parentRollId !== null) {
    if (typeof record.parentRollId !== 'string' || record.parentRollId.trim() === '') {
      throw new RollFeedInputError('parentRollId must be a roll id.');
    }
    parsed.parentRollId = record.parentRollId;
  }
  if (record.name !== undefined) {
    if (typeof record.name !== 'string' || record.name.trim() === '') {
      throw new RollFeedInputError('name must be a non-empty string.');
    }
    parsed.name = record.name;
  }
  return parsed;
}
