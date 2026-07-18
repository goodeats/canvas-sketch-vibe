import type { ComponentType, ReactNode } from 'react';
import type { LayerParamGroup } from '@shared/sketch';
import { DesignRowChrome, ListDesignPanel, ListDesignPanelAddButton } from '@/components/sidebar';
import { useDesignRows, type DesignRowContext } from './use-design-rows';

export interface DesignRowContentProps {
  context: DesignRowContext;
}

export interface DesignRowsListPanelProps {
  group: LayerParamGroup;
  title: string;
  inheritToggle?: ReactNode;
  RowComponent: ComponentType<DesignRowContentProps>;
}

export { DesignRowChrome };

export function DesignRowsListPanel({ group, title, inheritToggle, RowComponent }: DesignRowsListPanelProps) {
  const { rowContexts, addRow, isReady } = useDesignRows(group);

  return (
    <ListDesignPanel
      title={title}
      inheritToggle={inheritToggle}
      headerActions={(
        <ListDesignPanelAddButton
          label={`Add ${title.toLowerCase()} variant`}
          onClick={addRow}
          disabled={!isReady}
        />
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
