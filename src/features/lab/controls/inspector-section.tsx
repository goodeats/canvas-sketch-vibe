import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

export function InspectorSection({
  title,
  count,
  open,
  onOpenChange,
  issueCount,
  anchor,
  children
}: {
  title: string;
  count?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  issueCount: number;
  anchor: string;
  children: ReactNode;
}) {
  return (
    <details
      className="group/inspector min-w-0 border-t"
      open={open}
      onToggle={(event) => onOpenChange(event.currentTarget.open)}
      data-inspector-section=""
      data-lab-path={anchor}
    >
      <summary className="lab-inspector-summary flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 font-medium text-sm outline-offset-[-2px] hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronDown
          aria-hidden="true"
          className="size-3.5 shrink-0 -rotate-90 group-open/inspector:rotate-0"
        />
        <span>{title}</span>
        {count && <span className="font-normal text-muted-foreground text-xs tabular-nums">· {count}</span>}
        {issueCount > 0 ? (
          <span className="ml-auto text-destructive text-xs">
            {issueCount} {issueCount === 1 ? 'issue' : 'issues'}
          </span>
        ) : null}
      </summary>
      <div className="flex min-w-0 flex-col gap-2 px-3 pb-3 pt-1">{children}</div>
    </details>
  );
}
