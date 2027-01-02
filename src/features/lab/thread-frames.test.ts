import { pingPongOrder } from '@canvas-sketch-vibe/triangle-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  advanceFlipbookPlayback,
  type FlipbookPlaybackState,
  flipbookFrameIntervalMs,
  flipbookStillExportTarget,
  frameNeighbours
} from './thread-frames';

const frames = ['first', 'middle', 'last'].map((id) => ({
  id,
  seed: id,
  canvasWidth: 120,
  canvasHeight: 80
}));

describe('flipbookStillExportTarget (PAT-510 part 1)', () => {
  it('exports the displayed frame id and labels its number', () => {
    const frame = frames[1];
    expect(flipbookStillExportTarget(frame, { index: 1, count: 3, title: 'Tess layers' })).toEqual({
      kind: 'roll',
      rollId: 'middle',
      title: 'Tess layers',
      seed: 'middle',
      canvasWidth: 120,
      canvasHeight: 80,
      frameLabel: 'Frame 2 of 3'
    });
  });

  it('targets the scrubbed frame, not the roll that opened the flipbook', () => {
    // Opened on frame 7 (index 6); scrubbed/played to frame 4 (index 3).
    const thread = Array.from({ length: 7 }, (_, index) => ({
      id: `frame-${index + 1}`,
      seed: `seed-${index + 1}`,
      canvasWidth: 100 + index,
      canvasHeight: 80
    }));
    const opened = thread[6];
    const displayed = thread[3];
    expect(opened).toBeDefined();
    expect(displayed).toBeDefined();
    if (!opened || !displayed) return;
    expect(opened.id).toBe('frame-7');
    expect(
      flipbookStillExportTarget(displayed, {
        index: 3,
        count: thread.length,
        title: 'Opened on tip'
      })
    ).toMatchObject({
      kind: 'roll',
      rollId: 'frame-4',
      seed: 'seed-4',
      frameLabel: 'Frame 4 of 7'
    });
    expect(displayed.id).not.toBe(opened.id);
  });
});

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

function playUntilStopped(
  start: FlipbookPlaybackState,
  options: { count: number; loop: boolean; order: readonly number[] | null },
  fps: number
): { indexes: number[]; stoppedAt: FlipbookPlaybackState; ticks: number } {
  const interval = flipbookFrameIntervalMs(fps);
  const indexes: number[] = [start.index];
  let state = start;
  let ticks = 0;
  // Cap well above a 7-frame ping-pong pass so a stall fails the test.
  while (state.playing && ticks < 40) {
    vi.advanceTimersByTime(interval);
    ticks += 1;
    state = advanceFlipbookPlayback(state, options);
    if (state.playing || state.index !== indexes[indexes.length - 1]) {
      indexes.push(state.index);
    }
  }
  return { indexes, stoppedAt: state, ticks };
}

describe('advanceFlipbookPlayback ping-pong with Loop off (PAT-507)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([4, 12] as const)('finishes on frame 1 for a 7-frame flipbook at %i fps', (fps) => {
    const count = 7;
    const order = pingPongOrder(count);
    const { indexes, stoppedAt, ticks } = playUntilStopped(
      { index: 0, position: 0, playing: true },
      { count, loop: false, order },
      fps
    );

    expect(flipbookFrameIntervalMs(fps)).toBe(fps === 4 ? 250 : 83);
    // Forward through the last frame, reverse through frame 2, then land on frame 1.
    expect(indexes).toEqual([0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0]);
    expect(stoppedAt).toEqual({ index: 0, position: order.length - 1, playing: false });
    expect(ticks).toBe(indexes.length);
  });

  it('keeps looping when Loop is on without duplicating endpoints', () => {
    const count = 7;
    const order = pingPongOrder(count);
    let state: FlipbookPlaybackState = { index: 0, position: 0, playing: true };
    const indexes: number[] = [state.index];
    for (let tick = 0; tick < order.length + 1; tick += 1) {
      state = advanceFlipbookPlayback(state, { count, loop: true, order });
      indexes.push(state.index);
    }
    expect(indexes.slice(0, order.length)).toEqual([...order]);
    expect(indexes[order.length]).toBe(0);
    expect(state.playing).toBe(true);
  });

  it('stops at the last frame without ping-pong when Loop is off', () => {
    const { indexes, stoppedAt } = playUntilStopped(
      { index: 0, position: 0, playing: true },
      { count: 3, loop: false, order: null },
      12
    );
    expect(indexes).toEqual([0, 1, 2]);
    expect(stoppedAt.playing).toBe(false);
    expect(stoppedAt.index).toBe(2);
  });

  it('does not stall on one-frame or two-frame flipbooks', () => {
    expect(
      advanceFlipbookPlayback(
        { index: 0, position: 0, playing: true },
        { count: 1, loop: false, order: pingPongOrder(1) }
      )
    ).toEqual({ index: 0, position: 0, playing: false });

    const two = playUntilStopped(
      { index: 0, position: 0, playing: true },
      { count: 2, loop: false, order: pingPongOrder(2) },
      4
    );
    expect(two.indexes).toEqual([0, 1]);
    expect(two.stoppedAt.playing).toBe(false);
  });
});
