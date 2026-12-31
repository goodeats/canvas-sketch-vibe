import type { LayoutStyle, PlacementMode } from '@shared/sketch';
import { visibleLayoutFields } from '@shared/sketch';
import type { ReactNode } from 'react';
import { SidebarNumberField } from '../fields/sidebar-number-field';
import { SidebarSelectField } from '../fields/sidebar-select-field';
import { SidebarPanel, SidebarPanelPopover } from '../shell/sidebar-panel';
import { SidebarPanelRow } from '../shell/sidebar-panel-body';
import { LAYOUT_STYLE_OPTIONS, PLACEMENT_MODE_OPTIONS } from './basis-options';

export interface LayoutDesignPanelProps {
  layoutStyle: LayoutStyle;
  onLayoutStyleChange: (style: LayoutStyle) => void;
  layoutRows: number;
  onLayoutRowsChange: (value: number) => void;
  layoutColumns: number;
  onLayoutColumnsChange: (value: number) => void;
  triangleCount: number;
  onTriangleCountChange: (value: number) => void;
  placementMode: PlacementMode;
  onPlacementModeChange: (mode: PlacementMode) => void;
  bandCount: number;
  onBandCountChange: (value: number) => void;
  inheritToggle?: ReactNode;
}

export function LayoutDesignPanel({
  layoutStyle,
  onLayoutStyleChange,
  layoutRows,
  onLayoutRowsChange,
  layoutColumns,
  onLayoutColumnsChange,
  triangleCount,
  onTriangleCountChange,
  placementMode,
  onPlacementModeChange,
  bandCount,
  onBandCountChange,
  inheritToggle
}: LayoutDesignPanelProps) {
  const { isGrid } = visibleLayoutFields({ layoutStyle });

  return (
    <SidebarPanel
      title="Layout"
      inheritToggle={inheritToggle}
      popover={
        <SidebarPanelPopover title="Layout">
          <SidebarSelectField
            id="sidebar-layout-style"
            label="Style"
            value={layoutStyle}
            onValueChange={onLayoutStyleChange}
            options={LAYOUT_STYLE_OPTIONS}
            placeholder="Layout style"
          />
          <SidebarSelectField
            id="sidebar-layout-placement"
            label="Placement"
            value={placementMode}
            onValueChange={onPlacementModeChange}
            options={PLACEMENT_MODE_OPTIONS}
            placeholder="Placement mode"
          />
          <SidebarNumberField
            id="sidebar-layout-band-count"
            label="Band count"
            value={bandCount}
            onValueChange={onBandCountChange}
            inputProps={{ integer: true, type: 'number', min: 1 }}
          />
        </SidebarPanelPopover>
      }
    >
      {isGrid ? (
        <SidebarPanelRow className="w-full gap-2">
          <SidebarNumberField
            id="sidebar-layout-rows"
            label="Rows"
            value={layoutRows}
            onValueChange={onLayoutRowsChange}
            compact
            className="min-w-0 flex-1"
            inputClassName="w-full"
            inputProps={{ integer: true, max: 3000, type: 'number', min: 1 }}
          />
          <SidebarNumberField
            id="sidebar-layout-cols"
            label="Cols"
            value={layoutColumns}
            onValueChange={onLayoutColumnsChange}
            compact
            className="min-w-0 flex-1"
            inputClassName="w-full"
            inputProps={{ integer: true, max: 3000, type: 'number', min: 1 }}
          />
        </SidebarPanelRow>
      ) : (
        <SidebarPanelRow className="w-full">
          <SidebarNumberField
            id="sidebar-layout-count"
            label="Count"
            value={triangleCount}
            onValueChange={onTriangleCountChange}
            compact
            className="min-w-0 flex-1"
            inputClassName="w-full"
            inputProps={{ count: true, type: 'number', min: 1 }}
          />
        </SidebarPanelRow>
      )}
    </SidebarPanel>
  );
}
