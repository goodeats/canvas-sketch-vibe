import { generate, parseRecipe, RecipeError, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import type { LabIssue } from '@shared/rolls/lab';
import { useEffect, useState } from 'react';

const PREVIEW_DEBOUNCE_MS = 160;

export interface LabPreview {
  svg: string | null;
  issues: LabIssue[];
  error: string | null;
  /** True once the preview matches the current recipe, seed, and engine. */
  ready: boolean;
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

/** Debounced client preview. An invalid recipe keeps the last SVG. */
export function useLabPreview(recipe: unknown, seed: string, engineVersion: string): LabPreview {
  const recipeKey = JSON.stringify(recipe);
  const requestKey = `${recipeKey}\0${seed}\0${engineVersion}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [issues, setIssues] = useState<LabIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      try {
        const parsed = parseRecipe(JSON.parse(recipeKey) as unknown);
        const next = renderSvg(generate(parsed, seed, engineVersion));
        setSvg(next);
        setIssues([]);
        setError(null);
      } catch (caught) {
        const failed = issuesOf(caught);
        setIssues(failed.issues);
        setError(failed.message);
      }
      setPreviewKey(requestKey);
    }, PREVIEW_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [recipeKey, requestKey, seed, engineVersion]);

  return { svg, issues, error, ready: previewKey === requestKey && error === null && svg !== null };
}
