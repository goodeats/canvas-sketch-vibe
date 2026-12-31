import { PanelLeft, PanelRight, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ControlTooltip, IconButton } from '@/components/ui/icon-button';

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
  rightPhoneLabel,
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
  /** Visible phone label for the controls edge (e.g. "Controls" on Lab). */
  rightPhoneLabel: string;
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
      <div className="flex h-12 items-center gap-1 px-2 md:gap-1.5">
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
        <div className="app-top-mark mr-3 min-w-0 shrink overflow-hidden items-center gap-2">{brand}</div>
        <div
          ref={titleRef}
          data-app-header-title=""
          className="app-header-title min-w-0 flex-1 truncate px-1 empty:hidden"
        >
          {title}
        </div>
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1">
          <div
            ref={actionsRef}
            data-app-header-actions=""
            className="flex min-w-0 shrink-0 items-center gap-1"
          >
            {actions}
          </div>
          {hasRight ? (
            <ControlTooltip label={rightLabel}>
              <Button
                type="button"
                variant="outline"
                data-panel-toggle="right"
                className="min-h-11 shrink-0 gap-1.5 px-2.5 md:size-11 md:gap-0 md:border-transparent md:bg-transparent md:px-0 md:shadow-none md:hover:bg-accent"
                aria-label={rightLabel}
                aria-expanded={rightExpanded}
                aria-controls={rightControls}
                onClick={(event) => onToggleRight(event.currentTarget)}
              >
                <SlidersHorizontal className="size-4 md:hidden" aria-hidden="true" />
                <PanelRight className="hidden size-4 md:inline" aria-hidden="true" />
                <span className="font-medium text-sm md:hidden">
                  {rightExpanded ? 'Close' : rightPhoneLabel}
                </span>
              </Button>
            </ControlTooltip>
          ) : null}
        </div>
      </div>
    </header>
  );
}
