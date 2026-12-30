import { generate, type Recipe, RecipeError, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue } from '@shared/rolls/lab';
import { useEffect, useState } from 'react';
import { hasLabImage, parseLabDraft, type RecipeDraft } from './lab-draft';
import { labPreviewKind, recipeItemCount } from './lab-item-estimate';

const PREVIEW_DEBOUNCE_MS = 160;
const RASTER_PREVIEW_DEBOUNCE_MS = 400;
/** Cap server preview pixels so very large canvases still refresh quickly. */
const RASTER_PREVIEW_MAX_WIDTH = 1080;

export interface LabPreview {
  svg: string | null;
  /** Object URL for the server-rendered PNG used by high-density or textured recipes. */
  rasterSrc: string | null;
  issues: LabIssue[];
  error: string | null;
  /** True once the preview matches the current recipe, seed, and engine. */
  ready: boolean;
  /** True while a high-density recipe's server raster preview is pending. */
  rasterPending: boolean;
}

type PreparedPreview =
  | { kind: 'none' }
  | { kind: 'invalid'; error: unknown }
  | { kind: 'svg'; parsed: Recipe }
  | { kind: 'server-svg'; draft: RecipeDraft }
  | { kind: 'raster'; draft: RecipeDraft; width: number | null };

function issuesOf(error: unknown): { issues: LabIssue[]; message: string } {
  if (error instanceof RecipeError) {
    return {
      message: error.message,
      issues: error.issues.map((issue) => ({
        path: issue.path.map((part) => String(part)).join('.'),
        message: issue.message
      }))
    };
  }
  return { issues: [], message: error instanceof Error ? error.message : 'Could not preview.' };
}

export function preparePreview(recipeKey: string): PreparedPreview {
  if (recipeKey === 'null') return { kind: 'none' };
  try {
    const draft = JSON.parse(recipeKey) as RecipeDraft;
    const parsed = parseLabDraft(draft);
    const kind = labPreviewKind(recipeItemCount(parsed));
    if (parsed.surface || kind === 'raster') {
      return {
        kind: 'raster',
        draft,
        width: parsed.canvas.width > RASTER_PREVIEW_MAX_WIDTH ? RASTER_PREVIEW_MAX_WIDTH : null
      };
    }
    return hasLabImage(draft) ? { kind: 'server-svg', draft } : { kind: 'svg', parsed };
  } catch (error) {
    return { kind: 'invalid', error };
  }
}

async function readPreviewError(response: Response, fallback: string) {
  const body = (await response.json().catch(() => null)) as { message?: string; issues?: LabIssue[] } | null;
  return {
    error: body?.message ?? fallback,
    issues: body?.issues ?? []
  };
}

async function renderImagePreview(
  recipe: RecipeDraft,
  seed: string,
  engineVersion: string,
  signal: AbortSignal
) {
  const response = await fetch('/api/lab/export', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'image/svg+xml, application/json' },
    body: JSON.stringify({ recipe, seed, engineVersion, format: 'svg', includeMetadata: false }),
    signal
  });
  if (response.ok && response.headers.get('content-type')?.startsWith('image/svg+xml')) {
    return { svg: await response.text(), error: null, issues: [] };
  }
  const failed = await readPreviewError(response, 'Could not preview that image recipe.');
  return { svg: null, ...failed };
}

async function renderRasterPreview(
  recipe: RecipeDraft,
  seed: string,
  engineVersion: string,
  width: number | null,
  signal: AbortSignal
) {
  const response = await fetch('/api/lab/export', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'image/png, application/json' },
    body: JSON.stringify({
      recipe,
      seed,
      engineVersion,
      format: 'png',
      includeMetadata: false,
      ...(width === null ? {} : { width })
    }),
    signal
  });
  if (response.ok && response.headers.get('content-type')?.startsWith('image/png')) {
    return { blob: await response.blob(), error: null, issues: [] };
  }
  const failed = await readPreviewError(response, 'Could not preview that recipe.');
  return { blob: null, ...failed };
}

/**
 * Debounced preview. Recipes up to 20,000 items render inline SVG; higher-density
 * recipes fetch a server PNG so the DOM stays light. An invalid recipe keeps the
 * last preview. A null recipe skips drawing.
 */
export function useLabPreview(recipe: RecipeDraft | null, seed: string, engineVersion: string): LabPreview {
  const recipeKey = recipe === null ? 'null' : JSON.stringify(recipe);
  const requestKey = `${recipeKey}\0${seed}\0${engineVersion}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [rasterSrc, setRasterSrc] = useState<string | null>(null);
  const [issues, setIssues] = useState<LabIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [rasterPending, setRasterPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const prepared = preparePreview(recipeKey);
    const raster = prepared.kind === 'raster';
    setRasterPending(raster);

    async function draw() {
      if (prepared.kind === 'none') {
        setIssues([]);
        setError(null);
        setRasterPending(false);
        setPreviewKey(requestKey);
        return;
      }
      if (prepared.kind === 'invalid') {
        setRasterPending(false);
        const failed = issuesOf(prepared.error);
        setIssues(failed.issues);
        setError(failed.message);
        setPreviewKey(requestKey);
        return;
      }
      try {
        if (prepared.kind === 'raster') {
          const rendered = await renderRasterPreview(
            prepared.draft,
            seed,
            engineVersion,
            prepared.width,
            controller.signal
          );
          if (controller.signal.aborted) return;
          if (rendered.blob !== null) {
            const nextSrc = URL.createObjectURL(rendered.blob);
            setRasterSrc(nextSrc);
            setSvg(null);
          }
          setIssues(rendered.issues);
          setError(rendered.error);
        } else if (prepared.kind === 'server-svg') {
          const rendered = await renderImagePreview(prepared.draft, seed, engineVersion, controller.signal);
          if (controller.signal.aborted) return;
          if (rendered.svg !== null) {
            setSvg(rendered.svg);
            setRasterSrc(null);
          }
          setIssues(rendered.issues);
          setError(rendered.error);
        } else {
          const nextSvg = renderSvg(generate(prepared.parsed, seed, engineVersion));
          if (controller.signal.aborted) return;
          setSvg(nextSvg);
          setRasterSrc(null);
          setIssues([]);
          setError(null);
        }
      } catch (caught) {
        if (controller.signal.aborted) return;
        const failed = issuesOf(caught);
        setIssues(failed.issues);
        setError(failed.message);
      }
      setRasterPending(false);
      setPreviewKey(requestKey);
    }

    const handle = window.setTimeout(
      () => void draw(),
      raster ? RASTER_PREVIEW_DEBOUNCE_MS : PREVIEW_DEBOUNCE_MS
    );
    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
  }, [recipeKey, requestKey, seed, engineVersion]);

  useEffect(() => {
    if (rasterSrc === null) return;
    return () => URL.revokeObjectURL(rasterSrc);
  }, [rasterSrc]);

  return {
    svg,
    rasterSrc,
    issues,
    error,
    ready:
      previewKey === requestKey &&
      error === null &&
      (recipeKey === 'null' || svg !== null || rasterSrc !== null),
    rasterPending
  };
}
