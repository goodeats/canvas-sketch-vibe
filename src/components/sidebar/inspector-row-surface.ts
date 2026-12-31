import { cn } from '@/lib/utils';

/** Shared inspector row height — inputs, selects, and field pills all match. */
export const INSPECTOR_ROW_H = 'h-7 touch-ui:h-auto touch-ui:min-h-11';

/** Bordered field pill wrapping one or more inline controls. */
export const inspectorRowPillClass = cn(
  INSPECTOR_ROW_H,
  'flex min-w-0 items-stretch overflow-hidden rounded-md border border-border/60 bg-background/70',
  'transition-[border-color,box-shadow]',
  'hover:border-border/90',
  'focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20',
  'has-[[data-state=open]]:border-ring has-[[data-state=open]]:ring-2 has-[[data-state=open]]:ring-ring/20'
);

export const inspectorRowDividerClass = 'w-px shrink-0 self-stretch bg-border/60';

/** Select trigger / embedded control inside a row pill. */
export const inspectorRowControlClass = cn(
  INSPECTOR_ROW_H,
  'w-full min-w-0 rounded-none border-0 bg-transparent px-2 text-xs shadow-none',
  'focus-visible:border-0 focus-visible:ring-0',
  '[&>span]:truncate'
);

/** Native number / text input inside a row pill. */
export const inspectorRowInputClass =
  'w-full min-w-[2ch] inspector-input bg-transparent text-xs tabular-nums text-foreground outline-none';

/** Icon buttons in the row action rail (reorder, gear, eye, trash). */
export const inspectorRowCompactActionClass =
  'shrink-0 p-0 text-muted-foreground hover:text-foreground disabled:opacity-30';

export const inspectorRowActionClass = cn(inspectorRowCompactActionClass, 'size-6');

export const inspectorRowReorderClass =
  'flex w-4 touch-ui:w-auto touch-ui:flex-row shrink-0 flex-col items-center justify-center';

/** Fixed-width action rail so rows align when some slots are empty. */
export const inspectorRowActionsRailClass =
  'flex w-[4.5rem] touch-ui:w-auto touch-ui:ml-auto shrink-0 items-center justify-end';

export const inspectorRowActionSlotClass = 'flex size-6 touch-ui:size-11 items-center justify-center';
