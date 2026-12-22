import { defineAppHotkeys } from '@tanstack/react-hotkeys';

/**
 * Central Lab document shortcut catalog (PAT-303).
 * Register handlers with `useHotkey(appHotkeys['lab.undo'], …)` — there is no `useAppHotkey`.
 */
export const appHotkeys = defineAppHotkeys({
  'lab.undo': {
    hotkey: 'Mod+Z',
    meta: { name: 'Undo', group: 'Document' }
  },
  'lab.redo': {
    hotkey: {
      default: 'Mod+Y',
      mac: 'Mod+Shift+Z',
      alternates: [{ default: 'Mod+Shift+Z', mac: 'Mod+Y' }]
    },
    meta: { name: 'Redo', group: 'Document' }
  },
  'lab.copy': {
    hotkey: 'Mod+C',
    meta: { name: 'Copy', group: 'Document' }
  },
  'lab.paste': {
    hotkey: 'Mod+V',
    meta: { name: 'Paste', group: 'Document' }
  },
  // `lab.paste` has no TanStack handler: Lab listens to the native `paste` event
  // so Mod+V reads event.clipboardData without a clipboard-read prompt.
  'lab.duplicateLayer': {
    hotkey: 'Mod+D',
    meta: { name: 'Duplicate layer', group: 'Layers' },
    options: { preventDefault: true }
  },
  'lab.export': {
    hotkey: 'Mod+S',
    meta: { name: 'Export', group: 'Document' },
    options: { preventDefault: true }
  },
  'lab.palette': {
    hotkey: 'Mod+K',
    meta: { name: 'Find a control', group: 'Navigation' },
    options: { preventDefault: true }
  },
  'lab.paletteSlash': {
    hotkey: '/',
    meta: { name: 'Find a control', group: 'Navigation' },
    options: { preventDefault: true, ignoreInputs: true }
  }
});

declare module '@tanstack/react-hotkeys' {
  interface Register {
    appHotkeys: typeof appHotkeys;
  }
}
