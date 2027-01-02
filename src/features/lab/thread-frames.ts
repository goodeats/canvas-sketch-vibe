import type { LabThreadFrame } from '@shared/rolls/lab';

export function frameImageSrc(frame: LabThreadFrame): string {
  return `/api/rolls/${frame.id}.png`;
}

/** Still-image Export target for the flipbook frame currently on screen (PAT-510 part 1). */
export function flipbookStillExportTarget(
  frame: LabThreadFrame,
  options: { index: number; count: number; title: string }
) {
  const frameNumber = options.index + 1;
  return {
    kind: 'roll' as const,
    rollId: frame.id,
    title: options.title,
    seed: frame.seed,
    canvasWidth: frame.canvasWidth,
    canvasHeight: frame.canvasHeight,
    frameLabel: `Frame ${frameNumber} of ${options.count}`
  };
}

export interface FrameNeighbours {
  previous?: LabThreadFrame;
  next?: LabThreadFrame;
}

export function frameNeighbours(frames: readonly LabThreadFrame[], index: number): FrameNeighbours {
  if (!frames[index]) return {};
  return { previous: frames[index - 1], next: frames[index + 1] };
}

/** Delay between frames; matches the flipbook timer (min 16ms). */
export function flipbookFrameIntervalMs(fps: number): number {
  return Math.max(16, Math.round(1000 / fps));
}

export interface FlipbookPlaybackState {
  index: number;
  position: number;
  playing: boolean;
}

/**
 * One timer tick for Lab flipbook playback.
 *
 * `pingPongOrder` omits index 0 on the reverse pass so Loop-on can wrap
 * seamlessly. With Loop off, the reverse pass still needs one extra step to
 * frame 0 before stopping (PAT-507).
 */
export function advanceFlipbookPlayback(
  state: FlipbookPlaybackState,
  options: {
    count: number;
    loop: boolean;
    order: readonly number[] | null;
  }
): FlipbookPlaybackState {
  const { count, loop, order } = options;
  if (count <= 1) return { ...state, playing: false };

  if (order) {
    const nextPosition = state.position + 1;
    const nextIndex = order[nextPosition];
    if (nextPosition < order.length && nextIndex !== undefined) {
      return { index: nextIndex, position: nextPosition, playing: true };
    }
    if (loop) {
      return { index: order[0] ?? 0, position: 0, playing: true };
    }
    // `pingPongOrder` only appends a reverse pass (and omits 0) when count > 2.
    // Close that reverse pass on the real first frame, then stop on the next tick.
    if (order.length > count && state.index !== 0) {
      return { index: 0, position: state.position, playing: true };
    }
    return { ...state, playing: false };
  }

  if (state.index + 1 < count) {
    return { index: state.index + 1, position: state.position, playing: true };
  }
  if (loop) {
    return { index: 0, position: state.position, playing: true };
  }
  return { ...state, playing: false };
}
