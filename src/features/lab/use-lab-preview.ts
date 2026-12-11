import { generate, parseRecipe, RecipeError, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue } from '@shared/rolls/lab';
import { useEffect, useState } from 'react';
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

/** Debounced client preview. An invalid recipe keeps the last SVG. A null recipe skips drawing. */
export function useLabPreview(recipe: unknown | null, seed: string, engineVersion: string): LabPreview {
  const recipeKey = recipe === null ? 'null' : JSON.stringify(recipe);
  const requestKey = `${recipeKey}\0${seed}\0${engineVersion}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [issues, setIssues] = useState<LabIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [overCeiling, setOverCeiling] = useState<LivePreviewCeiling | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (recipeKey === 'null') {
        setIssues([]);
        setError(null);
        setOverCeiling(null);
        setPreviewKey(requestKey);
        return;
      }
      try {
        const parsed = parseRecipe(JSON.parse(recipeKey) as unknown);
        const over = livePreviewOverCeiling(recipeItemCount(parsed));
        if (over) {
          setOverCeiling(over);
          setIssues([]);
          setError(null);
        } else {
          setOverCeiling(null);
          const next = renderSvg(generate(parsed, seed, engineVersion));
          setSvg(next);
          setIssues([]);
          setError(null);
        }
      } catch (caught) {
        setOverCeiling(null);
        const failed = issuesOf(caught);
        setIssues(failed.issues);
        setError(failed.message);
      }
      setPreviewKey(requestKey);
    }, PREVIEW_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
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
