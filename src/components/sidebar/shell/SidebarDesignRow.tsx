import type { ReactNode } from 'react';
import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type SidebarDesignRowLayout = 'inline' | 'stacked';

export interface SidebarDesignRowProps {
  /** Slot before the eye toggle — reorder controls, drag handle, etc. */
  leading?: ReactNode;
  label?: string;
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  selected?: boolean;
  isActiveForRender?: boolean;
  inline: ReactNode;
  popover?: ReactNode;
  actions?: ReactNode;
  layout?: SidebarDesignRowLayout;
  className?: string;
}

/**
 * One design variant row — visibility, inline controls, gear popover, actions.
 * Use `inline` for a single row (original panel density); `stacked` when listing variants.
 */
export function SidebarDesignRow({
  leading,
  label,
  visible = true,
  onVisibleChange,
  selected = false,
  isActiveForRender = false,
  inline,
  popover,
  actions,
  layout = 'stacked',
  className
}: SidebarDesignRowProps) {
  const isHidden = visible === false;
  const showHeader = Boolean(leading || label || actions || popover);
  const actionCluster = actions || popover ? (
    <div className="flex shrink-0 items-center">
      {actions}
      {popover}
    </div>
  ) : null;

  const eyeToggle = onVisibleChange ? (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
      aria-label={visible ? 'Hide design variant' : 'Show design variant'}
      onClick={() => onVisibleChange(!visible)}
    >
      {visible ? <EyeIcon className="size-3.5" /> : <EyeOffIcon className="size-3.5" />}
    </Button>
  ) : null;

  return (
    <div
      className={cn(
        'group/row min-w-0 overflow-hidden rounded-md border border-border/50 bg-muted/15 transition-opacity',
        isActiveForRender && 'border-primary/35 bg-primary/5',
        selected && !isActiveForRender && 'bg-muted/35',
        isHidden && 'opacity-40',
        className
      )}
    >
      {layout === 'inline' ? (
        <div className="flex min-w-0 items-center gap-0.5 px-1 py-0.5">
          {leading}
          {eyeToggle}
          <div className="flex min-w-0 flex-1 items-center gap-1.5">{inline}</div>
          {actionCluster}
        </div>
      ) : (
        <>
          {showHeader ? (
            <div className="flex h-7 min-w-0 items-center gap-0.5 px-1">
              {leading}
              {eyeToggle}
              {label ? (
                <span className="min-w-0 truncate text-[11px] font-medium text-muted-foreground">{label}</span>
              ) : null}
              <div className="min-w-0 flex-1" />
              {actionCluster}
            </div>
          ) : null}
          <div
            className={cn(
              'min-w-0 px-2 pb-2',
              showHeader ? 'border-t border-border/30 pt-1.5' : 'pt-1.5'
            )}
          >
            {inline}
          </div>
        </>
      )}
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
      <div className="flex h-8 items-center gap-1 px-2.5">
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{title}</span>
        {inheritToggle}
        {headerActions}
      </div>
      <div className="flex flex-col gap-0.5 px-2 pb-1.5">{children}</div>
      {footer ? <div className="px-2.5 pb-2">{footer}</div> : null}
    </div>
  );
}
