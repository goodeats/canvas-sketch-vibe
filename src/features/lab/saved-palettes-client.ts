import {
  type PaletteApplyResult,
  type PaletteSummary,
  SAVED_DESIGNS_API_PATH,
  savedDesignPath
} from '@shared/saved-designs';

export type ApplyPaletteMode = 'copy' | 'link';

export interface LayerPaletteSource {
  id: string;
  name: string;
  linked: boolean;
}

export interface SavePaletteResult {
  design: PaletteSummary;
  created: boolean;
  propagated: PaletteApplyResult[];
}

export interface OverwritePaletteResult {
  design: PaletteSummary;
  propagated: PaletteApplyResult[];
}

async function readJson<T>(response: Response): Promise<T> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const message =
      body &&
      typeof body === 'object' &&
      'message' in body &&
      typeof (body as { message: unknown }).message === 'string'
        ? (body as { message: string }).message
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return body as T;
}

/** List named palettes for the Lab apply sheet. */
export async function listSavedPalettes(): Promise<PaletteSummary[]> {
  const response = await fetch(`${SAVED_DESIGNS_API_PATH}?kind=palette`, {
    headers: { accept: 'application/json' }
  });
  const body = await readJson<{ designs: PaletteSummary[] }>(response);
  return body.designs ?? [];
}

/** True when a palette with this name or id already exists. */
export async function namedPaletteExists(ref: string): Promise<boolean> {
  const response = await fetch(savedDesignPath(ref), {
    headers: { accept: 'application/json' }
  });
  if (response.status === 404) return false;
  if (!response.ok) {
    await readJson(response);
  }
  return true;
}

/** Create a named palette. The API rejects duplicate names with 409 instead of overwriting. */
export async function createNamedPalette(input: {
  name: string;
  colors: string[];
}): Promise<SavePaletteResult> {
  const response = await fetch(SAVED_DESIGNS_API_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ kind: 'palette', name: input.name, colors: input.colors })
  });
  return readJson<SavePaletteResult>(response);
}

/** Backwards-compatible name for {@link createNamedPalette}. */
export const saveNamedPalette = createNamedPalette;

/** Explicitly overwrite an existing named palette by id, propagating live-linked recipes. */
export async function overwriteNamedPalette(input: {
  id: string;
  colors: string[];
}): Promise<OverwritePaletteResult> {
  const response = await fetch(savedDesignPath(input.id), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ colors: input.colors })
  });
  return readJson<OverwritePaletteResult>(response);
}

/**
 * Apply a named palette onto a stored recipe layer.
 * `copy` (default) pastes hexes and clears any live link; `link` keeps a live binding.
 */
export async function applyNamedPalette(input: {
  palette: string;
  recipe: string;
  layerIndex: number;
  mode: ApplyPaletteMode;
}): Promise<PaletteApplyResult> {
  const response = await fetch(`${savedDesignPath(input.palette)}/apply`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      recipe: input.recipe,
      layerIndex: input.layerIndex,
      mode: input.mode
    })
  });
  const body = await readJson<{ apply: PaletteApplyResult }>(response);
  return body.apply;
}

/** Whether Lab can offer overwrite for this layer's palette source. */
export function canOverwritePalette(source: LayerPaletteSource | null): boolean {
  return Boolean(source?.name);
}

/** Default apply mode for the Lab sheet (unlinked copy). */
export function defaultApplyMode(): ApplyPaletteMode {
  return 'copy';
}
