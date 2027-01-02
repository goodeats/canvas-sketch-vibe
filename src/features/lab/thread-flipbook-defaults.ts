/** Playback rates offered in the Lab flipbook (PAT-511). */
export const FLIPBOOK_FPS_OPTIONS = [2, 4, 6, 8, 12, 24] as const;
export type FlipbookFps = (typeof FLIPBOOK_FPS_OPTIONS)[number];

/** Default for discrete / re-rolled thread stills. */
export const FLIPBOOK_FPS_DISCRETE = 4 satisfies FlipbookFps;

/** Default when continuous / smooth motion is on (PAT-506). */
export const FLIPBOOK_FPS_CONTINUOUS = 12 satisfies FlipbookFps;

export function defaultFlipbookFps(continuousMotion = false): FlipbookFps {
  return continuousMotion ? FLIPBOOK_FPS_CONTINUOUS : FLIPBOOK_FPS_DISCRETE;
}

/** True when Escape should leave an open nested menu/popover alone (PAT-511). */
export function flipbookEscapeBlockedByNestedOverlay(root: ParentNode = document): boolean {
  return Boolean(
    root.querySelector(
      '[data-state="open"][role="menu"], [data-state="open"][role="listbox"], [data-state="open"][role="dialog"], [data-state="open"][role="tree"], [data-radix-select-viewport]'
    )
  );
}
