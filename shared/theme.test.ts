import { describe, expect, it } from 'vitest';
import { readPanelRightOpen, readSidebarOpen, readThemeChoice, themeClassName } from './theme.js';

describe('readThemeChoice', () => {
  it.each([
    [undefined, 'system'],
    [null, 'system'],
    ['', 'system'],
    ['theme=light', 'light'],
    ['theme=dark', 'dark'],
    ['theme=system', 'system'],
    ['theme=blue', 'system'],
    ['theme=DARK', 'system'],
    ['a=1; theme=dark; b=2', 'dark'],
    ['othertheme=dark', 'system'],
    ['theme%20=dark', 'system'],
    ['x=theme=dark', 'system'],
    ['theme=dark=extra', 'system'],
    ['theme=%6Cight', 'light'],
    [' theme = dark ', 'dark'],
    ['novalue; theme=light', 'light']
  ])('reads %j as %s', (header, expected) => {
    expect(readThemeChoice(header)).toBe(expected);
  });
});

describe('readSidebarOpen', () => {
  it.each([
    [undefined, true],
    ['sidebar_state=false', false],
    ['sidebar_state=true', true],
    ['sidebar_state=nope', true]
  ] as const)('reads %j as %s', (header, expected) => {
    expect(readSidebarOpen(header)).toBe(expected);
  });
});

describe('readPanelRightOpen', () => {
  it.each([
    [undefined, null],
    ['panel_right_state=true', true],
    ['panel_right_state=false', false],
    ['panel_right_state=nope', null]
  ] as const)('reads %j as %s', (header, expected) => {
    expect(readPanelRightOpen(header)).toBe(expected);
  });
});

describe('themeClassName', () => {
  it.each([
    ['light', 'light'],
    ['dark', 'dark'],
    ['system', undefined]
  ] as const)('maps %s to %s', (theme, expected) => {
    expect(themeClassName(theme)).toBe(expected);
  });
});

it('reads each preference independently from a combined cookie header', () => {
  const header = 'theme=dark; sidebar_state=false; panel_right_state=true';

  expect(readThemeChoice(header)).toBe('dark');
  expect(readSidebarOpen(header)).toBe(false);
  expect(readPanelRightOpen(header)).toBe(true);
});
