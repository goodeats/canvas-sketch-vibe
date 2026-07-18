import { SidebarColorField } from '../fields/sidebar-color-field';
import { SidebarNumberField } from '../fields/sidebar-number-field';
import { SidebarPanelRow } from '../shell/sidebar-panel-body';
import { SidebarPanel, SidebarPanelPopover } from '../shell/sidebar-panel';

export interface BackgroundDesignPanelProps {
  backgroundTop: string;
  onBackgroundTopChange: (value: string) => void;
  backgroundBottom: string;
  onBackgroundBottomChange: (value: string) => void;
  accentColor: string;
  onAccentColorChange: (value: string) => void;
  showLayeredControls: boolean;
  driftSpeed: number;
  onDriftSpeedChange: (value: number) => void;
  ambientLight: number;
  onAmbientLightChange: (value: number) => void;
  keyLightIntensity: number;
  onKeyLightIntensityChange: (value: number) => void;
  fillLightIntensity: number;
  onFillLightIntensityChange: (value: number) => void;
  fogNear: number;
  onFogNearChange: (value: number) => void;
  fogFar: number;
  onFogFarChange: (value: number) => void;
}

export function BackgroundDesignPanel({
  backgroundTop,
  onBackgroundTopChange,
  backgroundBottom,
  onBackgroundBottomChange,
  accentColor,
  onAccentColorChange,
  showLayeredControls,
  driftSpeed,
  onDriftSpeedChange,
  ambientLight,
  onAmbientLightChange,
  keyLightIntensity,
  onKeyLightIntensityChange,
  fillLightIntensity,
  onFillLightIntensityChange,
  fogNear,
  onFogNearChange,
  fogFar,
  onFogFarChange
}: BackgroundDesignPanelProps) {
  return (
    <SidebarPanel
      title="Background"
      popover={(
        <SidebarPanelPopover title="Background">
          <SidebarColorField
            id="sidebar-bg-accent"
            label="Accent"
            value={accentColor}
            onValueChange={onAccentColorChange}
          />
          {showLayeredControls ? (
            <>
              <SidebarNumberField
                id="sidebar-bg-drift"
                label="Drift speed"
                value={driftSpeed}
                onValueChange={onDriftSpeedChange}
                inputProps={{ type: 'number', step: '0.0001' }}
              />
              <SidebarNumberField
                id="sidebar-bg-ambient"
                label="Ambient light"
                value={ambientLight}
                onValueChange={onAmbientLightChange}
                inputProps={{ type: 'number', step: '0.1', min: 0 }}
              />
              <SidebarNumberField
                id="sidebar-bg-key-light"
                label="Key light"
                value={keyLightIntensity}
                onValueChange={onKeyLightIntensityChange}
                inputProps={{ type: 'number', step: '0.1', min: 0 }}
              />
              <SidebarNumberField
                id="sidebar-bg-fill-light"
                label="Fill light"
                value={fillLightIntensity}
                onValueChange={onFillLightIntensityChange}
                inputProps={{ type: 'number', step: '0.1', min: 0 }}
              />
              <SidebarNumberField
                id="sidebar-bg-fog-near"
                label="Fog near"
                value={fogNear}
                onValueChange={onFogNearChange}
                inputProps={{ type: 'number', min: 0 }}
              />
              <SidebarNumberField
                id="sidebar-bg-fog-far"
                label="Fog far"
                value={fogFar}
                onValueChange={onFogFarChange}
                inputProps={{ type: 'number', min: 0 }}
              />
            </>
          ) : null}
        </SidebarPanelPopover>
      )}
    >
      <SidebarPanelRow>
        <SidebarColorField
          id="sidebar-bg-top"
          label="Top"
          value={backgroundTop}
          onValueChange={onBackgroundTopChange}
          compact
        />
        <SidebarColorField
          id="sidebar-bg-bottom"
          label="Bottom"
          value={backgroundBottom}
          onValueChange={onBackgroundBottomChange}
          compact
        />
      </SidebarPanelRow>
    </SidebarPanel>
  );
}
