import type { ReactNode } from 'react';
import type { SidebarSelectOption } from '../fields/sidebar-select-field';
import { SidebarSelectField } from '../fields/sidebar-select-field';
import { SidebarPanel, SidebarPanelPopover } from '../shell/sidebar-panel';

export interface FormatBasisDesignPanelProps<F extends string, B extends string> {
  title: string;
  format: F;
  onFormatChange: (format: F) => void;
  formatOptions: SidebarSelectOption<F>[];
  formatLabel?: string;
  formatPlaceholder?: string;
  basis: B;
  onBasisChange: (basis: B) => void;
  basisOptions: SidebarSelectOption<B>[];
  basisLabel?: string;
  basisPlaceholder?: string;
  inheritToggle?: ReactNode;
  inline: ReactNode;
  popoverExtra?: ReactNode;
  popoverClassName?: string;
}

/**
 * Shared shell for design types with format + basis enums (Size, Line).
 * Inline body holds the primary value range; popover holds format, basis, and extras.
 */
export function FormatBasisDesignPanel<F extends string, B extends string>({
  title,
  format,
  onFormatChange,
  formatOptions,
  formatLabel = 'Format',
  formatPlaceholder,
  basis,
  onBasisChange,
  basisOptions,
  basisLabel = 'Basis',
  basisPlaceholder,
  inheritToggle,
  inline,
  popoverExtra,
  popoverClassName
}: FormatBasisDesignPanelProps<F, B>) {
  const slug = title.toLowerCase();

  return (
    <SidebarPanel
      title={title}
      bodyLayout="stack"
      inheritToggle={inheritToggle}
      popover={(
        <SidebarPanelPopover title={title} className={popoverClassName}>
          <SidebarSelectField
            id={`sidebar-${slug}-format`}
            label={formatLabel}
            value={format}
            onValueChange={onFormatChange}
            options={formatOptions}
            placeholder={formatPlaceholder ?? `${title} format`}
          />
          <SidebarSelectField
            id={`sidebar-${slug}-basis`}
            label={basisLabel}
            value={basis}
            onValueChange={onBasisChange}
            options={basisOptions}
            placeholder={basisPlaceholder ?? `${title} basis`}
          />
          {popoverExtra}
        </SidebarPanelPopover>
      )}
    >
      {inline}
    </SidebarPanel>
  );
}
