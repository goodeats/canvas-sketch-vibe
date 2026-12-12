import { generate, RecipeError, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue } from '@shared/rolls/lab';
import { useEffect, useState } from 'react';
import { hasLabImage, parseLabDraft, type RecipeDraft } from './lab-draft';
import { type LivePreviewCeiling, livePreviewOverCeiling, recipeItemCount } from './lab-item-estimate';

const PREVIEW_DEBOUNCE_MS = 160;

export interface LabPreview {
  svg: string | null;
  issues: LabIssue[];
  error: string | null;
  /** True once the preview matches the current recipe, seed, and engine. */
  ready: boolean;
  /** Set when the recipe parses but is too large for a live SVG; the last SVG stays. */
  overCeiling: LivePreviewCeiling | null;
}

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
  const body = (await response.json().catch(() => null)) as { message?: string; issues?: LabIssue[] } | null;
  return {
    svg: null,
    error: body?.message ?? 'Could not preview that image recipe.',
    issues: body?.issues ?? []
  };
}

/** Debounced preview. An invalid recipe keeps the last SVG. A null recipe skips drawing. */
export function useLabPreview(recipe: RecipeDraft | null, seed: string, engineVersion: string): LabPreview {
  const recipeKey = recipe === null ? 'null' : JSON.stringify(recipe);
  const requestKey = `${recipeKey}\0${seed}\0${engineVersion}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [issues, setIssues] = useState<LabIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [overCeiling, setOverCeiling] = useState<LivePreviewCeiling | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function draw() {
      if (recipeKey === 'null') {
        setIssues([]);
        setError(null);
        setOverCeiling(null);
        setPreviewKey(requestKey);
        return;
      }
      try {
        const draft = JSON.parse(recipeKey) as RecipeDraft;
        const parsed = parseLabDraft(draft);
        const over = livePreviewOverCeiling(recipeItemCount(parsed));
        const rendered = over
          ? { svg: null, issues: [], error: null }
          : hasLabImage(draft)
            ? await renderImagePreview(draft, seed, engineVersion, controller.signal)
            : { svg: renderSvg(generate(parsed, seed, engineVersion)), issues: [], error: null };
        if (controller.signal.aborted) return;
        setOverCeiling(over);
        if (rendered.svg !== null) setSvg(rendered.svg);
        setIssues(rendered.issues);
        setError(rendered.error);
      } catch (caught) {
        if (controller.signal.aborted) return;
        setOverCeiling(null);
        const failed = issuesOf(caught);
        setIssues(failed.issues);
        setError(failed.message);
      }
      setPreviewKey(requestKey);
    }
    const handle = window.setTimeout(() => void draw(), PREVIEW_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
  }, [recipeKey, requestKey, seed, engineVersion]);

  return {
    svg,
    issues,
    error,
    ready:
      previewKey === requestKey &&
      error === null &&
      (recipeKey === 'null' || svg !== null || overCeiling !== null),
    overCeiling
  };
}
