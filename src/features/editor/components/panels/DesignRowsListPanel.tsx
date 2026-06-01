import type { ComponentType, ReactNode } from 'react';
import { ChevronDownIcon, ChevronUpIcon, CopyIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import type { LayerParamGroup } from '@shared/sketch';
import { designGroupLabel } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { ListDesignPanel, SidebarDesignRow } from '@/components/sidebar';
import { cn } from '@/lib/utils';
import { useDesignRows, type DesignRowContext } from './useDesignRows';

export interface DesignRowContentProps {
  context: DesignRowContext;
}

export interface DesignRowsListPanelProps {
  group: LayerParamGroup;
  title: string;
  inheritToggle?: ReactNode;
  RowComponent: ComponentType<DesignRowContentProps>;
}

const rowActionClass =
  'size-6 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100';

/** Single variant: original flat panel row. Multiple variants: labeled cards with reorder. */
export function DesignRowChrome({
  group,
  context,
  inline,
  popover
}: {
  group: LayerParamGroup;
  context: DesignRowContext;
  inline: ReactNode;
  popover?: ReactNode;
}) {
  const multi = context.rowCount > 1;

  if (!multi) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <div className="min-w-0 flex-1">{inline}</div>
        {popover}
      </div>
    );
  }

  const reorder = (
    <div className="flex shrink-0 flex-col">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="size-4 rounded-sm"
        aria-label={`Move ${designGroupLabel(group, context.rowIndex)} up`}
        disabled={!context.canMoveUp}
        onClick={context.onMoveUp}
      >
        <ChevronUpIcon className="size-3" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="size-4 rounded-sm"
        aria-label={`Move ${designGroupLabel(group, context.rowIndex)} down`}
        disabled={!context.canMoveDown}
        onClick={context.onMoveDown}
      >
        <ChevronDownIcon className="size-3" />
      </Button>
    </div>
  );

  return (
    <SidebarDesignRow
      layout="stacked"
      leading={reorder}
      label={designGroupLabel(group, context.rowIndex)}
      visible={context.row.visible}
      onVisibleChange={context.onVisibleChange}
      isActiveForRender={context.isActiveForRender}
      inline={inline}
      popover={popover}
      actions={(
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={rowActionClass}
            aria-label={`Duplicate ${designGroupLabel(group, context.rowIndex)}`}
            onClick={context.onDuplicate}
          >
            <CopyIcon className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={rowActionClass}
            aria-label={`Delete ${designGroupLabel(group, context.rowIndex)}`}
            onClick={context.onDelete}
          >
            <Trash2Icon className="size-3.5" />
          </Button>
        </>
      )}
    />
  );
}

export function DesignRowsListPanel({ group, title, inheritToggle, RowComponent }: DesignRowsListPanelProps) {
  const { rowContexts, addRow, isReady } = useDesignRows(group);

  return (
    <ListDesignPanel
      title={title}
      inheritToggle={inheritToggle}
      headerActions={(
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={cn('size-6 text-muted-foreground hover:text-foreground')}
          aria-label={`Add ${title.toLowerCase()} variant`}
          title={`Add ${title.toLowerCase()} variant`}
          onClick={addRow}
          disabled={!isReady}
        >
          <PlusIcon className="size-3.5" />
        </Button>
      )}
    >
      {isReady
        ? rowContexts.map((context) => (
            <RowComponent key={context.row.id} context={context} />
          ))
        : null}
    </ListDesignPanel>
  );
}
