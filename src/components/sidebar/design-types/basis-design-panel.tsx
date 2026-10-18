import type { ReactNode } from 'react';
import type { SidebarSelectOption, SidebarSelectOptionGroup } from '../fields/sidebar-select-field';
import { SidebarSelectField } from '../fields/sidebar-select-field';
import { SidebarPanel, SidebarPanelPopover } from '../shell/sidebar-panel';
import type { SidebarPanelBodyLayout } from '../shell/sidebar-panel-body';

export interface BasisDesignPanelProps<T extends string> {
  title: string;
  basis: T;
  onBasisChange: (value: T) => void;
  basisOptions: SidebarSelectOption<T>[] | SidebarSelectOptionGroup<T>[];
  basisLabel?: string;
  basisPlaceholder?: string;
  inline?: ReactNode;
  popoverContent?: ReactNode;
  inheritToggle?: ReactNode;
  headerActions?: ReactNode;
  bodyLayout?: SidebarPanelBodyLayout;
}

/**
 * Shared shell for design types driven by a basis enum (Fill, Stroke, Rotate, Size format, etc.).
 * Inline row shows the primary basis control; gear popover holds secondary settings.
 */
export function BasisDesignPanel<T extends string>({
  title,
  basis,
  onBasisChange,
  basisOptions,
  basisLabel = 'Basis',
  basisPlaceholder,
  inline,
  popoverContent,
  inheritToggle,
  headerActions,
  bodyLayout = 'inline'
}: BasisDesignPanelProps<T>) {
  const basisField = (
    <SidebarSelectField
      id={`sidebar-${title.toLowerCase()}-basis`}
      label={basisLabel}
      value={basis}
      onValueChange={onBasisChange}
      options={basisOptions}
      placeholder={basisPlaceholder ?? `${title} basis`}
      compact
    />
  );

  return (
    <SidebarPanel
      title={title}
      bodyLayout={bodyLayout}
      inheritToggle={inheritToggle}
      headerActions={headerActions}
      popover={
        popoverContent ? <SidebarPanelPopover title={title}>{popoverContent}</SidebarPanelPopover> : undefined
      }
    >
      {inline ?? basisField}
    </SidebarPanel>
  );
}

export function BasisSelectInline<T extends string>({
  title,
  basis,
  onBasisChange,
  basisOptions,
  basisLabel = 'Basis',
  basisPlaceholder,
  fullWidth = false
}: Pick<
  BasisDesignPanelProps<T>,
  'title' | 'basis' | 'onBasisChange' | 'basisOptions' | 'basisLabel' | 'basisPlaceholder'
> & { fullWidth?: boolean }) {
  return (
    <SidebarSelectField
      id={`sidebar-${title.toLowerCase()}-basis-inline`}
      label={basisLabel}
      value={basis}
      onValueChange={onBasisChange}
      options={basisOptions}
      placeholder={basisPlaceholder ?? `${title} basis`}
      compact
      className={fullWidth ? 'w-full' : 'min-w-0 flex-1'}
      triggerClassName={fullWidth ? 'h-8 w-full text-xs' : 'h-8 min-w-0 flex-1 text-xs'}
    />
  );
}
