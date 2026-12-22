import { describe, expect, it } from 'vitest';
import { frameNeighbours } from './thread-frames';

const frames = ['first', 'middle', 'last'].map((id) => ({
  id,
  seed: id,
  canvasWidth: 120,
  canvasHeight: 80
}));

describe('frameNeighbours', () => {
  it('shows only the next frame at the start', () => {
    expect(frameNeighbours(frames, 0)).toEqual({ previous: undefined, next: frames[1] });
  });

  it('shows both adjacent frames in the middle', () => {
    expect(frameNeighbours(frames, 1)).toEqual({ previous: frames[0], next: frames[2] });
  });

  it('shows only the previous frame at the end', () => {
    expect(frameNeighbours(frames, 2)).toEqual({ previous: frames[1], next: undefined });
  });

  it('shows no neighbours for a single frame', () => {
    expect(frameNeighbours(frames.slice(0, 1), 0)).toEqual({});
  });

  it('shows no neighbours when the current frame is missing', () => {
    expect(frameNeighbours(frames, -1)).toEqual({});
  });
});
