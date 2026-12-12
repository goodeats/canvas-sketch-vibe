import type { LabIssue } from '@shared/rolls/lab';

/** Inline copy shown on the Name field. */
export const NAME_REQUIRED = 'Add a name before saving.';

const NAME_ISSUE: LabIssue = { path: 'name', message: NAME_REQUIRED };

/** Fallbacks for store and input errors whose raw text names internal fields. */
const GENERIC_SAVE_ERROR = 'Could not save. Try again.';
const CHECK_SAVE_ERROR = 'Could not save. Check the recipe, seed, and engine, then try again.';
const ENGINE_ERROR = 'That engine isn’t available. Pick another engine and try again.';
const MISSING_ROLL_ERROR = 'That roll isn’t available any more.';
const MISSING_RECIPE_ERROR = 'That recipe isn’t in your library any more.';
const STALE_ROLL_ERROR =
  'That roll was saved before this engine could replay it. Re-roll it on the latest engine.';

export interface SaveFailure {
  /** Banner copy. Null when the error points at one or more fields instead. */
  message: string | null;
  issues: LabIssue[];
  /** Field path to focus after the error, if it belongs to one control. */
  focus: string | null;
}

interface SaveResponseBody {
  message?: unknown;
  issues?: unknown;
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function issuesOf(value: unknown): LabIssue[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((issue) => {
    if (typeof issue !== 'object' || issue === null) return [];
    const record = issue as { path?: unknown; message?: unknown };
    const path = textOf(record.path);
    const message = textOf(record.message);
    return path && message ? [{ path, message }] : [];
  });
}

/** Rewrite known store/input errors into UI wording; null means "show the inline name error". */
function plainReason(message: string): string | null {
  if (/needs a name/i.test(message)) return null;
  if (/no roll with id/i.test(message)) return MISSING_ROLL_ERROR;
  if (/no stored recipe named/i.test(message)) return MISSING_RECIPE_ERROR;
  if (/has no stored scene/i.test(message)) return STALE_ROLL_ERROR;
  if (/engine( version)? .*not retained|unresolved engine pin|engine pin is unresolved/i.test(message)) {
    return ENGINE_ERROR;
  }
  if (/Expected JSON \{/i.test(message)) return CHECK_SAVE_ERROR;
  if (/engineVersion/.test(message)) return ENGINE_ERROR;
  if (/schemaVersion/.test(message)) return CHECK_SAVE_ERROR;
  if (/[a-z]+[A-Z][A-Za-z]*/.test(message)) return CHECK_SAVE_ERROR;
  if (/JSON|[{}[\]"]|```|^\s*✖/m.test(message)) return GENERIC_SAVE_ERROR;
  if (message.length > 160) return GENERIC_SAVE_ERROR;
  return message;
}

/**
 * Turn a failed `POST /api/rolls` into what Lab shows. Field issues render under
 * their control, so the banner stays empty for them. Known store and input errors
 * are rewritten so raw JSON or internal field names never reach the Lab UI.
 */
export function describeSaveFailure(body: SaveResponseBody | null): SaveFailure {
  const issues = issuesOf(body?.issues);
  if (issues.length > 0) {
    return { message: null, issues, focus: issues[0]?.path === 'name' ? 'name' : null };
  }
  const reason = textOf(body?.message);
  if (/needs a name/i.test(reason)) {
    return { message: null, issues: [NAME_ISSUE], focus: 'name' };
  }
  if (!reason) return { message: GENERIC_SAVE_ERROR, issues: [], focus: null };
  return { message: plainReason(reason) ?? GENERIC_SAVE_ERROR, issues: [], focus: null };
}

/** The same inline error used before the request, so both paths read identically. */
export function missingNameFailure(): SaveFailure {
  return { message: null, issues: [NAME_ISSUE], focus: 'name' };
}
