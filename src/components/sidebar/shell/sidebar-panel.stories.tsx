import type { Meta, StoryObj } from '@storybook/react';
import { ROTATE_BASIS_GROUPS } from '../design-types/basis-options';
import { SidebarNumberField } from '../fields/sidebar-number-field';
import { SidebarPercentField, SidebarPercentSlider } from '../fields/sidebar-percent-field';
import { SidebarSelectField } from '../fields/sidebar-select-field';
import { SidebarPanel, SidebarPanelPopover } from '../shell/sidebar-panel';
import { SidebarPanelRow } from '../shell/sidebar-panel-body';
import { SidebarPanelStack } from '../shell/sidebar-panel-stack';
import { panelStackDecorator } from '../stories/decorators';

const meta = {
  title: 'Sidebar/Shell',
  component: SidebarPanel,
  decorators: [panelStackDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta<typeof SidebarPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SinglePanel: Story = {
  args: {
    title: 'Frame',
    children: (
      <>
        <SidebarNumberField
          id="frame-w"
          label="W"
          value={1080}
          onValueChange={() => undefined}
          compact
          inputProps={{ type: 'number', min: 100 }}
        />
        <SidebarNumberField
          id="frame-h"
          label="H"
          value={1920}
          onValueChange={() => undefined}
          compact
          inputProps={{ type: 'number', min: 100 }}
        />
      </>
    )
  }
};

export const WithSettingsPopover: Story = {
  args: {
    title: 'Layout',
    popover: (
      <SidebarPanelPopover title="Layout">
        <p className="text-xs text-muted-foreground">Secondary layout controls live in the gear popover.</p>
      </SidebarPanelPopover>
    ),
    children: (
      <SidebarNumberField
        id="layout-count"
        label="Count"
        value={240}
        onValueChange={() => undefined}
        compact
        inputProps={{ type: 'number', min: 1 }}
      />
    )
  }
};

export const StackBodyLayout: Story = {
  name: 'Stack body (percent inputs + popover sliders)',
  args: {
    title: 'Size',
    bodyLayout: 'stack',
    popover: (
      <SidebarPanelPopover title="Size">
        <SidebarPercentSlider
          id="size-min"
          label="Min (%)"
          value={8}
          onValueChange={() => undefined}
          min={0.01}
          max={100}
        />
        <SidebarPercentSlider
          id="size-max"
          label="Max (%)"
          value={14}
          onValueChange={() => undefined}
          min={0.01}
          max={100}
        />
      </SidebarPanelPopover>
    ),
    children: (
      <SidebarPanelRow className="w-full gap-2">
        <SidebarPercentField
          id="size-min"
          label="Min (%)"
          value={8}
          onValueChange={() => undefined}
          compact
          className="min-w-0 flex-1"
          inputClassName="w-full"
          min={0.01}
          max={100}
        />
        <SidebarPercentField
          id="size-max"
          label="Max (%)"
          value={14}
          onValueChange={() => undefined}
          compact
          className="min-w-0 flex-1"
          inputClassName="w-full"
          min={0.01}
          max={100}
        />
      </SidebarPanelRow>
    )
  }
};

export const PanelRow: Story = {
  name: 'Panel row (basis + suffix)',
  args: {
    title: 'Rotate',
    children: (
      <SidebarPanelRow>
        <SidebarSelectField
          id="shell-rotate-basis"
          label="Basis"
          value="defined"
          onValueChange={() => undefined}
          options={ROTATE_BASIS_GROUPS}
          compact
        />
        <SidebarNumberField
          id="shell-rotate-degrees"
          label="°"
          value={45}
          onValueChange={() => undefined}
          compact
          inputProps={{ type: 'number', step: 1 }}
        />
      </SidebarPanelRow>
    )
  }
};

export const PanelStack: Story = {
  args: {
    title: 'Stack',
    children: null
  },
  render: () => (
    <SidebarPanelStack>
      <SidebarPanel title="Frame">
        <SidebarPanelRow className="w-full gap-2">
          <SidebarNumberField
            id="w"
            label="W"
            value={1080}
            onValueChange={() => undefined}
            compact
            className="min-w-0 flex-1"
            inputClassName="w-full"
          />
          <SidebarNumberField
            id="h"
            label="H"
            value={1920}
            onValueChange={() => undefined}
            compact
            className="min-w-0 flex-1"
            inputClassName="w-full"
          />
        </SidebarPanelRow>
      </SidebarPanel>
      <SidebarPanel title="Layout">
        <SidebarPanelRow className="w-full">
          <SidebarNumberField
            id="count"
            label="Count"
            value={120}
            onValueChange={() => undefined}
            compact
            className="min-w-0 flex-1"
            inputClassName="w-full"
          />
        </SidebarPanelRow>
      </SidebarPanel>
    </SidebarPanelStack>
  )
};
