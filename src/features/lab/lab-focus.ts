import type { FocusTarget } from './lab-focus-targets';

/** LayerList listens for this to open the layer controls before a nested field is focused. */
export const LAB_EXPAND_LAYER_EVENT = 'lab:expand-layer';
export const LAB_FOCUS_HIGHLIGHT_CLASS = 'lab-focus-highlight';

const HIGHLIGHT_MS = 1500;
const FOCUSABLE_SELECTOR = [
  'input:not([type="hidden"]):not([type="file"]):not([type="color"]):not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'button:not(:disabled)',
  'summary',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function expandLayerFor(path: string) {
  const match = /^layers\.(\d+)/.exec(path);
  if (!match) return;
  window.dispatchEvent(new CustomEvent(LAB_EXPAND_LAYER_EVENT, { detail: { index: Number(match[1]) } }));
}

function findContainer(value: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-lab-path="${value}"]`);
}

function focusContainer(container: HTMLElement) {
  // Native disclosures keep their fields mounted so a composer jump can reveal them.
  for (
    let section = container.closest<HTMLDetailsElement>('details[data-inspector-section]');
    section;
    section = section.parentElement?.closest<HTMLDetailsElement>('details[data-inspector-section]') ?? null
  ) {
    section.open = true;
  }
  const control =
    container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ??
    container.closest('details[data-inspector-section]')?.querySelector('summary') ??
    container;
  control.scrollIntoView({
    block: 'center',
    behavior: prefersReducedMotion() ? 'auto' : 'smooth'
  });
  control.focus({ preventScroll: true });

  container.classList.add(LAB_FOCUS_HIGHLIGHT_CLASS);
  window.setTimeout(() => container.classList.remove(LAB_FOCUS_HIGHLIGHT_CLASS), HIGHLIGHT_MS);
}

/**
 * Scroll to an existing Lab control, focus it, and briefly ring it. A collapsed
 * layer inspector is opened first; a control that is not mounted yet (a phone sheet
 * opening) gets one frame to appear.
 */
export function focusLabTarget(target: FocusTarget): void {
  const value = target.path ?? target.anchor;
  if (!value || typeof document === 'undefined') return;

  expandLayerFor(value);

  const attempt = (retry: boolean) => {
    requestAnimationFrame(() => {
      const container =
        findContainer(value) ?? (!retry && target.fallbackPath ? findContainer(target.fallbackPath) : null);
      if (!container) {
        if (retry) attempt(false);
        return;
      }
      focusContainer(container);
    });
  };
  attempt(true);
}
