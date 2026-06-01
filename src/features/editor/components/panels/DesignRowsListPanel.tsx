import type { ComponentType, ReactNode, ReactElement } from 'react';
import { cloneElement, isValidElement } from 'react';
import { PlusIcon } from 'lucide-react';
import type { LayerParamGroup } from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { DesignRowPopover, DesignVariantFieldGroup, DesignVariantRow, ListDesignPanel } from '@/components/sidebar';
import { cn } from '@/lib/utils';
import { useDesignRows, type DesignRowContext } from './useDesignRows';

function withPopoverPlacement(popover: ReactNode, inline: boolean): ReactNode {
  if (!popover || !isValidElement(popover)) {
    return popover;
  }

  const element = popover as ReactElement<{ inline?: boolean }>;
  if (element.type === DesignRowPopover) {
    return cloneElement(element, { inline });
  }

  return popover;
}

export interface DesignRowContentProps {
  context: DesignRowContext;
}

export interface DesignRowsListPanelProps {
  group: LayerParamGroup;
  title: string;
  inheritToggle?: ReactNode;
  RowComponent: ComponentType<DesignRowContentProps>;
}

/** Single variant: flat pill. Multiple variants: row with fixed action rail. */
export function DesignRowChrome({
  context,
  primary,
  secondary,
  popover
}: {
  context: DesignRowContext;
  primary: ReactNode;
  secondary?: ReactNode;
  popover?: ReactNode;
}) {
  const multi = context.rowCount > 1;

  if (!multi) {
    return (
      <DesignVariantFieldGroup
        primary={primary}
        secondary={secondary}
        trailing={withPopoverPlacement(popover, true)}
      />
    );
  }

  return (
    <DesignVariantRow
      reorder={{
        canMoveUp: context.canMoveUp,
        canMoveDown: context.canMoveDown,
        onMoveUp: context.onMoveUp,
        onMoveDown: context.onMoveDown
      }}
      visible={context.row.visible}
      onVisibleChange={context.onVisibleChange}
      onDelete={context.onDelete}
      canDelete={context.canDelete}
      settings={withPopoverPlacement(popover, false)}
      reserveSettingsSlot
    >
      <DesignVariantFieldGroup primary={primary} secondary={secondary} />
    </DesignVariantRow>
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
