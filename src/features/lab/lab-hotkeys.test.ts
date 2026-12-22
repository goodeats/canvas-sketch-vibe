import assert from 'node:assert/strict';
import { findAppHotkeyConflicts } from '@tanstack/react-hotkeys';
import { describe, it } from 'vitest';
import { appHotkeys } from './lab-hotkeys';

describe('lab app hotkeys', () => {
  it('declares no cross-platform conflicts', () => {
    assert.deepEqual(findAppHotkeyConflicts(appHotkeys), []);
  });
});
