import type { ReactNode } from 'react';
import { EyeIcon, EyeOffIcon, GripVerticalIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface SidebarDesignRowProps {
  /** Row label shown when no inline controls fill the header area. */
  label?: string;
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  selected?: boolean;
  onSelect?: () => void;
  inline: ReactNode;
  popover?: ReactNode;
  actions?: ReactNode;
  reorderable?: boolean;
  className?: string;
}

/**
 * One linked-list design row — visibility, select, inline value, gear popover, actions.
 * Reorder handle is presentational until layer design CRUD lands.
 */
export function SidebarDesignRow({
  label,
  visible = true,
  onVisibleChange,
  selected = false,
  onSelect,
  inline,
  popover,
  actions,
  reorderable = false,
  className
}: SidebarDesignRowProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 items-start gap-1 rounded-md border border-border/60 bg-muted/20 p-1',
        selected ? 'ring-1 ring-primary/40' : undefined,
        className
      )}
    >
      {reorderable ? (
        <div className="flex h-7 w-4 shrink-0 items-center justify-center text-muted-foreground/70">
          <GripVerticalIcon className="size-3.5" aria-hidden />
        </div>
      ) : null}

      {onVisibleChange ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-7 shrink-0"
          aria-label={visible ? 'Hide design row' : 'Show design row'}
          onClick={() => onVisibleChange(!visible)}
        >
          {visible ? <EyeIcon className="size-3.5" /> : <EyeOffIcon className="size-3.5" />}
        </Button>
      ) : null}

      <button
        type="button"
        className={cn(
          'flex min-w-0 flex-1 items-center gap-1.5 text-left',
          onSelect ? 'cursor-pointer' : 'cursor-default'
        )}
        onClick={onSelect}
        disabled={!onSelect}
      >
        {label ? <span className="shrink-0 text-[11px] font-medium text-muted-foreground">{label}</span> : null}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">{inline}</div>
      </button>

      {actions}
      {popover}
    </div>
  );
}

export interface ListDesignPanelProps {
  title: string;
  children: ReactNode;
  inheritToggle?: ReactNode;
  footer?: ReactNode;
  headerActions?: ReactNode;
}

/** Stack of design rows with optional footer action (e.g. add color, add rotation entry). */
export function ListDesignPanel({ title, children, inheritToggle, footer, headerActions }: ListDesignPanelProps) {
  return (
    <div className="border-b border-border/50 last:border-b-0">
      <div className="flex h-8 items-center gap-1.5 px-2.5">
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{title}</span>
        {inheritToggle}
        {headerActions}
      </div>
      <div className="flex flex-col gap-2 px-2.5 pb-2">{children}</div>
      {footer ? <div className="px-2.5 pb-2">{footer}</div> : null}
    </div>
  );
}
