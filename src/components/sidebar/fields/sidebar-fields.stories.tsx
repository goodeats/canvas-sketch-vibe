import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { SidebarColorField } from '../fields/sidebar-color-field';
import { SidebarInheritToggle } from '../fields/sidebar-inherit-toggle';
import { SidebarNumberField } from '../fields/sidebar-number-field';
import { SidebarPercentField, SidebarPercentSlider } from '../fields/sidebar-percent-field';
import { SidebarSelectField } from '../fields/sidebar-select-field';
import { SidebarPanel, SidebarPanelPopover } from '../shell/sidebar-panel';
import { SidebarPanelRow } from '../shell/sidebar-panel-body';
import { sidebarDecorator } from '../stories/decorators';

const meta = {
  title: 'Sidebar/Fields',
  decorators: [sidebarDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const NumberField: Story = {
  render: function Render() {
    const [value, setValue] = useState(240);
    return (
      <SidebarPanelRow className="w-full">
        <SidebarNumberField
          id="demo-number"
          label="Count"
          value={value}
          onValueChange={setValue}
          compact
          className="min-w-0 flex-1"
          inputClassName="w-full"
          inputProps={{ type: 'number', min: 1 }}
        />
      </SidebarPanelRow>
    );
  }
};

export const PercentField: Story = {
  render: function Render() {
    const [value, setValue] = useState(12.5);
    return (
      <SidebarPanelRow className="w-full">
        <SidebarPercentField
          id="demo-percent"
          label="Min (%)"
          value={value}
          onValueChange={setValue}
          compact
          className="min-w-0 flex-1"
          inputClassName="w-full"
          min={0.01}
          max={100}
          step={0.1}
        />
      </SidebarPanelRow>
    );
  }
};

export const PercentFieldWithPopoverSlider: Story = {
  name: 'Percent field + popover slider',
  render: function Render() {
    const [min, setMin] = useState(3);
    const [max, setMax] = useState(14);

    return (
      <SidebarPanel
        title="Size"
        bodyLayout="stack"
        popover={(
          <SidebarPanelPopover title="Size">
            <SidebarPercentSlider
              id="demo-size-min"
              label="Min (%)"
              value={min}
              onValueChange={setMin}
              min={0.01}
              max={100}
              step={0.1}
            />
            <SidebarPercentSlider
              id="demo-size-max"
              label="Max (%)"
              value={max}
              onValueChange={setMax}
              min={0.01}
              max={100}
              step={0.1}
            />
          </SidebarPanelPopover>
        )}
      >
        <SidebarPanelRow className="w-full gap-2">
          <SidebarPercentField
            id="demo-size-min"
            label="Min (%)"
            value={min}
            onValueChange={setMin}
            compact
            className="min-w-0 flex-1"
            inputClassName="w-full"
            min={0.01}
            max={100}
            step={0.1}
          />
          <SidebarPercentField
            id="demo-size-max"
            label="Max (%)"
            value={max}
            onValueChange={setMax}
            compact
            className="min-w-0 flex-1"
            inputClassName="w-full"
            min={0.01}
            max={100}
            step={0.1}
          />
        </SidebarPanelRow>
      </SidebarPanel>
    );
  }
};

export const ColorField: Story = {
  render: function Render() {
    const [value, setValue] = useState('#ff6b35');
    return <SidebarColorField id="demo-color" label="Fill" value={value} onValueChange={setValue} compact />;
  }
};

export const SelectField: Story = {
  render: function Render() {
    const [value, setValue] = useState('paletteLoop');
    return (
      <SidebarSelectField
        id="demo-select"
        label="Basis"
        value={value}
        onValueChange={setValue}
        compact
        options={[
          { value: 'defined', label: 'Defined color' },
          { value: 'random', label: 'Random' },
          { value: 'paletteLoop', label: 'Palette loop' }
        ]}
      />
    );
  }
};

export const InheritToggle: Story = {
  render: function Render() {
    const [inherited, setInherited] = useState(true);
    return <SidebarInheritToggle inherited={inherited} onToggle={setInherited} />;
  }
};
