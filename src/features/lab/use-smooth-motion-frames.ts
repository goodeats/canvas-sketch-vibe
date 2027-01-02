import { generate, parseRecipe, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import type { LabThreadFrame } from '@shared/rolls/lab';
import { useEffect, useState } from 'react';
import {
  expandSmoothMotionSteps,
  SMOOTH_MOTION_STEPS,
  type SmoothMotionCompatibility,
  smoothMotionThreadCompatibility
} from './smooth-motion';
import { frameImageSrc } from './thread-frames';

export type FlipbookDisplayFrame = LabThreadFrame & {
  /** Overrides the stored PNG when Smooth motion draws an in-between. */
  src?: string;
  virtual?: boolean;
};

type LoadedRoll = {
  id: string;
  seed: string;
  engineVersion: string;
  recipe: unknown;
  canvasWidth: number;
  canvasHeight: number;
};

async function loadRoll(frame: LabThreadFrame, signal: AbortSignal): Promise<LoadedRoll> {
  const [metaResponse, recipeResponse] = await Promise.all([
    fetch(`/api/rolls/${encodeURIComponent(frame.id)}`, { signal, headers: { accept: 'application/json' } }),
    fetch(`/api/rolls/${encodeURIComponent(frame.id)}.json`, { signal })
  ]);
  if (!metaResponse.ok || !recipeResponse.ok) {
    throw new Error('Could not load roll for Smooth motion.');
  }
  const meta = (await metaResponse.json()) as {
    roll?: { engineVersion?: string; seed?: string };
  };
  const recipeBody = (await recipeResponse.json()) as { recipe?: unknown };
  const engineVersion = meta.roll?.engineVersion;
  if (typeof engineVersion !== 'string' || !recipeBody.recipe) {
    throw new Error('Could not load roll for Smooth motion.');
  }
  return {
    id: frame.id,
    seed: frame.seed,
    engineVersion,
    recipe: recipeBody.recipe,
    canvasWidth: frame.canvasWidth,
    canvasHeight: frame.canvasHeight
  };
}

function svgSrc(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function renderVirtual(
  recipe: unknown,
  seed: string,
  engineVersion: string,
  size: { canvasWidth: number; canvasHeight: number },
  key: string
): FlipbookDisplayFrame {
  const parsed = parseRecipe(recipe);
  const svg = renderSvg(generate(parsed, seed, engineVersion));
  return {
    id: key,
    seed,
    canvasWidth: size.canvasWidth,
    canvasHeight: size.canvasHeight,
    src: svgSrc(svg),
    virtual: true
  };
}

/**
 * When Smooth motion is enabled, load adjacent roll recipes and expand compatible
 * pairs with in-between SVG frames. Incompatible threads stay on stored PNGs and
 * expose a reason for the flipbook UI.
 */
export function useSmoothMotionFrames(
  frames: LabThreadFrame[],
  enabled: boolean
): {
  displayFrames: FlipbookDisplayFrame[];
  compatibility: SmoothMotionCompatibility | null;
  pending: boolean;
  resolveSrc: (frame: FlipbookDisplayFrame) => string;
} {
  const [state, setState] = useState<{
    key: string;
    displayFrames: FlipbookDisplayFrame[] | null;
    compatibility: SmoothMotionCompatibility | null;
    pending: boolean;
  }>({ key: '', displayFrames: null, compatibility: null, pending: false });

  const key = `${enabled}:${frames.map((frame) => frame.id).join(',')}`;

  useEffect(() => {
    if (!enabled || frames.length < 2) {
      setState({ key, displayFrames: null, compatibility: null, pending: false });
      return;
    }
    const controller = new AbortController();
    setState((current) => ({ ...current, key, pending: true, compatibility: null }));
    void (async () => {
      try {
        const loaded = await Promise.all(frames.map((frame) => loadRoll(frame, controller.signal)));
        if (controller.signal.aborted) return;
        const compatibility = smoothMotionThreadCompatibility(loaded);
        if (!compatibility.ok) {
          setState({ key, displayFrames: null, compatibility, pending: false });
          return;
        }
        const expanded: FlipbookDisplayFrame[] = [];
        for (let index = 0; index < loaded.length; index++) {
          const current = loaded[index];
          if (!current) continue;
          expanded.push({
            id: current.id,
            seed: current.seed,
            canvasWidth: current.canvasWidth,
            canvasHeight: current.canvasHeight
          });
          const next = loaded[index + 1];
          if (!next) continue;
          const steps = expandSmoothMotionSteps(current.recipe, next.recipe, SMOOTH_MOTION_STEPS);
          steps.forEach((recipe, stepIndex) => {
            expanded.push(
              renderVirtual(
                recipe,
                current.seed,
                current.engineVersion,
                current,
                `${current.id}->${next.id}:${stepIndex}`
              )
            );
          });
        }
        if (controller.signal.aborted) return;
        setState({ key, displayFrames: expanded, compatibility, pending: false });
      } catch {
        if (controller.signal.aborted) return;
        setState({
          key,
          displayFrames: null,
          compatibility: { ok: false, reason: 'Could not prepare Smooth motion for these frames.' },
          pending: false
        });
      }
    })();
    return () => controller.abort();
  }, [enabled, frames, key]);

  const active = state.key === key ? state : { displayFrames: null, compatibility: null, pending: enabled };
  const displayFrames = enabled && active.displayFrames ? active.displayFrames : frames;

  return {
    displayFrames,
    compatibility: enabled ? active.compatibility : null,
    pending: enabled ? active.pending : false,
    resolveSrc: (frame) => frame.src ?? frameImageSrc(frame)
  };
}
