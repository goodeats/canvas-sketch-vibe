import type { SketchListItem } from '@shared/sketch';
import { sketchTypes } from '@shared/sketch';

export function getSketchListDescription(sketch: SketchListItem): string {
  const trimmed = sketch.description.trim();
  if (trimmed) {
    return trimmed;
  }
  return sketchTypes[sketch.type]?.description ?? 'No description yet.';
}

/** Tooltip text only when the sketch has a user-written description. */
export function getSketchListTooltip(sketch: SketchListItem): string | null {
  const trimmed = sketch.description.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getSketchEditorLabel(editorMode: SketchListItem['editorMode']): string | null {
  if (editorMode === 'script') {
    return 'Script';
  }
  if (editorMode === 'json') {
    return 'JSON';
  }
  return null;
}

/** Compact label for list rows (newest first). */
export function formatSketchListDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDiff = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86_400_000);

  if (dayDiff === 0) {
    return 'Today';
  }
  if (dayDiff === 1) {
    return 'Yesterday';
  }
  if (dayDiff < 7 && dayDiff > 0) {
    return date.toLocaleDateString(undefined, { weekday: 'short' });
  }

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
  });
}

export function formatSketchUpdatedAt(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}
