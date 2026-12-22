import { describe, expect, it } from 'vitest';
import { pingPongFrames, pingPongOrder } from '../src/sequence/ping-pong.js';

describe('pingPongOrder', () => {
  it('returns the forward then backward order without repeating endpoints', () => {
    expect(pingPongOrder(3)).toEqual([0, 1, 2, 1]);
    expect(pingPongOrder(4)).toEqual([0, 1, 2, 3, 2, 1]);
    expect(pingPongOrder(6)).toEqual([0, 1, 2, 3, 4, 5, 4, 3, 2, 1]);
  });

  it('leaves 0, 1, and 2 frames unchanged', () => {
    expect(pingPongOrder(0)).toEqual([]);
    expect(pingPongOrder(1)).toEqual([0]);
    expect(pingPongOrder(2)).toEqual([0, 1]);
  });
});

describe('pingPongFrames', () => {
  it('returns the items in ping-pong order without mutating the input', () => {
    const frames = ['a', 'b', 'c', 'd'];
    const copy = [...frames];

    expect(pingPongFrames(frames)).toEqual(['a', 'b', 'c', 'd', 'c', 'b']);
    expect(frames).toEqual(copy);
    expect(pingPongFrames(frames)).not.toBe(frames);
  });

  it('handles empty and short inputs', () => {
    expect(pingPongFrames([])).toEqual([]);
    expect(pingPongFrames(['only'])).toEqual(['only']);
    expect(pingPongFrames(['a', 'b'])).toEqual(['a', 'b']);
  });
});
