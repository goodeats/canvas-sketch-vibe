import { describe, expect, it } from 'vitest';
import {
  defaultFlipbookFps,
  FLIPBOOK_FPS_CONTINUOUS,
  FLIPBOOK_FPS_DISCRETE,
  FLIPBOOK_FPS_OPTIONS,
  flipbookEscapeBlockedByNestedOverlay
} from './thread-flipbook-defaults';

describe('flipbook fps defaults (PAT-511)', () => {
  it('offers 2–24 including mid speeds', () => {
    expect([...FLIPBOOK_FPS_OPTIONS]).toEqual([2, 4, 6, 8, 12, 24]);
  });

  it('defaults discrete threads to 4 fps and continuous motion to 12', () => {
    expect(defaultFlipbookFps()).toBe(FLIPBOOK_FPS_DISCRETE);
    expect(defaultFlipbookFps(false)).toBe(4);
    expect(defaultFlipbookFps(true)).toBe(FLIPBOOK_FPS_CONTINUOUS);
    expect(defaultFlipbookFps(true)).toBe(12);
  });
});

describe('flipbookEscapeBlockedByNestedOverlay (PAT-511)', () => {
  it('blocks Escape when a nested menu or listbox is open', () => {
    const root = {
      querySelector: (selector: string) =>
        selector.includes('[role="menu"]') ? ({ role: 'menu' } as Element) : null
    } as ParentNode;
    expect(flipbookEscapeBlockedByNestedOverlay(root)).toBe(true);
  });

  it('allows Escape when no nested overlay is open', () => {
    const root = { querySelector: () => null } as unknown as ParentNode;
    expect(flipbookEscapeBlockedByNestedOverlay(root)).toBe(false);
  });
});
