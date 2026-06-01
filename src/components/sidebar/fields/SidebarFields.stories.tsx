import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { SidebarColorField } from '../fields/SidebarColorField';
import { SidebarInheritToggle } from '../fields/SidebarInheritToggle';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import { SidebarPercentField } from '../fields/SidebarPercentField';
import { SidebarSelectField } from '../fields/SidebarSelectField';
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
      <SidebarNumberField
        id="demo-number"
        label="Count"
        value={value}
        onValueChange={setValue}
        compact
        inputProps={{ type: 'number', min: 1 }}
      />
    );
  }
};

export const PercentField: Story = {
  render: function Render() {
    const [value, setValue] = useState(12.5);
    return (
      <SidebarPercentField
        id="demo-percent"
        label="Min (%)"
        value={value}
        onValueChange={setValue}
        compact
        min={0.01}
        max={100}
        step={0.1}
      />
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
