import type { LabThreadFrame } from '@shared/rolls/lab';

export function frameImageSrc(frame: LabThreadFrame): string {
  return `/api/rolls/${frame.id}.png`;
}

export interface FrameNeighbours {
  previous?: LabThreadFrame;
  next?: LabThreadFrame;
}

export function frameNeighbours(frames: readonly LabThreadFrame[], index: number): FrameNeighbours {
  if (!frames[index]) return {};
  return { previous: frames[index - 1], next: frames[index + 1] };
}
