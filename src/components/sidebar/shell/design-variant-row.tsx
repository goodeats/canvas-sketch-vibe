import type { ReactNode } from 'react';
import { ChevronDownIcon, ChevronUpIcon, EyeIcon, EyeOffIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  INSPECTOR_ROW_H,
  inspectorRowActionClass,
  inspectorRowActionSlotClass,
  inspectorRowActionsRailClass,
  inspectorRowDividerClass,
  inspectorRowPillClass,
  inspectorRowReorderClass
} from '../inspector-row-surface';
import { cn } from '@/lib/utils';

export interface DesignVariantRowReorderProps {
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

export interface DesignVariantRowProps {
  showReorder?: boolean;
  reorder?: DesignVariantRowReorderProps;
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  onDelete?: () => void;
  canDelete?: boolean;
  showVariantActions?: boolean;
  /** Gear / settings popover in the action rail. */
  settings?: ReactNode;
  /** Fixed-width action rail so rows align when some slots are empty. */
  reserveSettingsSlot?: boolean;
  actionsRailClassName?: string;
  children: ReactNode;
  className?: string;
}

function ReorderButtons({
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown
}: DesignVariantRowReorderProps) {
  return (
    <div className={inspectorRowReorderClass}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={cn(inspectorRowActionClass, 'size-4 rounded-sm')}
        aria-label="Move variant up"
        disabled={!canMoveUp}
        onClick={onMoveUp}
      >
        <ChevronUpIcon className="size-2.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={cn(inspectorRowActionClass, 'size-4 rounded-sm')}
        aria-label="Move variant down"
        disabled={!canMoveDown}
        onClick={onMoveDown}
      >
        <ChevronDownIcon className="size-2.5" />
      </Button>
    </div>
  );
}

/**
 * Flat variant row: reorder | field pill | settings + eye + trash (always visible).
 */
export function DesignVariantRow({
  showReorder = true,
  reorder,
  visible = true,
  onVisibleChange,
  onDelete,
  canDelete = true,
  showVariantActions = true,
  settings,
  reserveSettingsSlot = false,
  actionsRailClassName,
  children,
  className
}: DesignVariantRowProps) {
  const isHidden = visible === false;
  const showSettingsSlot = reserveSettingsSlot || Boolean(settings);

  return (
    <div
      className={cn(
        INSPECTOR_ROW_H,
        'flex min-w-0 items-center gap-1',
        isHidden && 'opacity-45',
        className
      )}
    >
      {showReorder ? <ReorderButtons {...reorder} /> : null}
      <div className="min-w-0 flex-1">{children}</div>
      {showVariantActions || showSettingsSlot ? (
        <div className={cn(inspectorRowActionsRailClass, actionsRailClassName)}>
          {showSettingsSlot ? (
            <div className={inspectorRowActionSlotClass}>{settings ?? null}</div>
          ) : null}
          {showVariantActions ? (
            <>
              {onVisibleChange ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className={inspectorRowActionClass}
                  aria-label={visible ? 'Hide variant' : 'Show variant'}
                  onClick={() => onVisibleChange(!visible)}
                >
                  {visible ? <EyeIcon className="size-3.5" /> : <EyeOffIcon className="size-3.5" />}
                </Button>
              ) : null}
              {onDelete ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className={inspectorRowActionClass}
                  aria-label="Delete variant"
                  disabled={!canDelete}
                  onClick={onDelete}
                >
                  <Trash2Icon className="size-3.5" />
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface DesignVariantFieldGroupProps {
  primary: ReactNode;
  secondary?: ReactNode;
  /** Trailing slot inside the pill (single-variant gear). */
  trailing?: ReactNode;
  /** Keep trailing gear width even when empty so rows align. */
  reserveTrailingSlot?: boolean;
  className?: string;
}

/** Field pill — primary + optional secondary + trailing settings. */
export function DesignVariantFieldGroup({
  primary,
  secondary,
  trailing,
  reserveTrailingSlot = false,
  className
}: DesignVariantFieldGroupProps) {
  const showTrailing = reserveTrailingSlot || Boolean(trailing);

  return (
    <div className={cn(inspectorRowPillClass, className)}>
      <div className="flex min-w-0 flex-1 items-center">{primary}</div>
      {secondary ? (
        <>
          <div className={inspectorRowDividerClass} aria-hidden />
          <div className="flex min-w-0 flex-1 items-center">{secondary}</div>
        </>
      ) : null}
      {showTrailing ? (
        <>
          <div className={inspectorRowDividerClass} aria-hidden />
          <div className="flex h-7 w-7 shrink-0 items-center justify-center">{trailing ?? null}</div>
        </>
      ) : null}
    </div>
  );
}
