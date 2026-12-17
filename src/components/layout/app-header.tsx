import { PanelLeft, PanelRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { IconButton } from '@/components/ui/icon-button';

/**
 * Unified single-row header for the signed-in shell.
 * Left: nav toggle and the phone wordmark. Center: title slot. Right: route actions
 * and, only when the page has a controls edge, the inspector toggle.
 */
export function AppHeader({
  ready,
  brand,
  title,
  actions,
  titleRef,
  actionsRef,
  leftLabel,
  leftExpanded,
  leftControls,
  onToggleLeft,
  hasRight,
  rightLabel,
  rightExpanded,
  rightControls,
  onToggleRight
}: {
  ready: boolean;
  brand?: ReactNode;
  title?: ReactNode;
  actions?: ReactNode;
  titleRef: (node: HTMLDivElement | null) => void;
  actionsRef: (node: HTMLDivElement | null) => void;
  leftLabel: string;
  leftExpanded: boolean;
  leftControls: string;
  onToggleLeft: (button: HTMLButtonElement) => void;
  hasRight: boolean;
  rightLabel: string;
  rightExpanded: boolean;
  rightControls?: string;
  onToggleRight: (button: HTMLButtonElement) => void;
}) {
  return (
    <header
      data-panels-ready={ready ? 'true' : 'false'}
      data-app-header="unified"
      className="app-topbar sticky top-0 z-30 flex shrink-0 flex-col justify-end border-b border-hairline bg-surface-raised/90 backdrop-blur-md"
    >
      <div className="flex h-12 items-center gap-1.5 px-2">
        <IconButton
          type="button"
          variant="ghost"
          data-panel-toggle="left"
          className="size-11 shrink-0"
          label={leftLabel}
          aria-expanded={leftExpanded}
          aria-controls={leftControls}
          onClick={(event) => onToggleLeft(event.currentTarget)}
        >
          <PanelLeft />
        </IconButton>
        <div className="app-top-mark min-w-0 items-center gap-2">{brand}</div>
        <div
          ref={titleRef}
          data-app-header-title=""
          className="app-header-title min-w-0 flex-1 truncate px-1 empty:hidden"
        >
          {title}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <div ref={actionsRef} data-app-header-actions="" className="flex shrink-0 items-center gap-1">
            {actions}
          </div>
          {hasRight ? (
            <IconButton
              type="button"
              variant="ghost"
              data-panel-toggle="right"
              className="size-11"
              label={rightLabel}
              aria-expanded={rightExpanded}
              aria-controls={rightControls}
              onClick={(event) => onToggleRight(event.currentTarget)}
            >
              <PanelRight />
            </IconButton>
          ) : null}
        </div>
      </div>
    </header>
  );
}
