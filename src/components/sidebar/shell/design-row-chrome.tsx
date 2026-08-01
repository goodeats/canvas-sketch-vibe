import type { ReactElement, ReactNode } from 'react';
import { cloneElement, isValidElement } from 'react';
import { DesignRowPopover } from '../fields/design-row-fields';
import { DesignVariantFieldGroup, DesignVariantRow } from './design-variant-row';

export interface DesignRowChromeContext {
  rowCount: number;
  row: { visible: boolean };
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onVisibleChange: (visible: boolean) => void;
  onDelete: () => void;
  canDelete: boolean;
}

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

/** Single variant: flat pill with trailing gear. Multiple: reorder + gear + eye + trash rail. */
export function DesignRowChrome({
  context,
  primary,
  secondary,
  popover
}: {
  context: DesignRowChromeContext;
  primary: ReactNode;
  secondary?: ReactNode;
  popover?: ReactNode;
}) {
  const multi = context.rowCount > 1;
  const settings = withPopoverPlacement(popover, !multi);

  if (!multi) {
    return (
      <DesignVariantFieldGroup
        primary={primary}
        secondary={secondary}
        trailing={settings}
        reserveTrailingSlot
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
      settings={settings}
      reserveSettingsSlot
    >
      <DesignVariantFieldGroup primary={primary} secondary={secondary} />
    </DesignVariantRow>
  );
}
