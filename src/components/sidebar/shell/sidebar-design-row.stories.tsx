import type { FillBasis } from '@shared/sketch';
import type { Meta, StoryObj } from '@storybook/react';
import { CopyIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { BasisSelectInline } from '../design-types/basis-design-panel';
import { FILL_BASIS_OPTIONS } from '../design-types/basis-options';
import { SidebarNumberField } from '../fields/sidebar-number-field';
import { ListDesignPanel, ListDesignPanelAddButton, SidebarDesignRow } from '../shell/sidebar-design-row';
import { SidebarPanelPopover } from '../shell/sidebar-panel';
import { SidebarPanelStack } from '../shell/sidebar-panel-stack';
import { panelStackDecorator } from '../stories/decorators';

const meta = {
  title: 'Sidebar/Shell/Design Rows',
  decorators: [panelStackDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const SingleVariant: Story = {
  name: 'Single variant (flat)',
  render: function Render() {
    const [fillBasis, setFillBasis] = useState<FillBasis>('paletteLoop');

    return (
      <div className="flex w-72 items-center gap-1">
        <div className="min-w-0 flex-1">
          <BasisSelectInline
            title="Fill"
            basis={fillBasis}
            onBasisChange={setFillBasis}
            basisOptions={FILL_BASIS_OPTIONS}
          />
        </div>
        <SidebarPanelPopover title="Fill">
          <p className="text-xs text-muted-foreground">Secondary fill settings.</p>
        </SidebarPanelPopover>
      </div>
    );
  }
};

export const MultiVariantCard: Story = {
  name: 'Multi variant (stacked card)',
  render: function Render() {
    const [visible, setVisible] = useState(true);
    const [fillBasis, setFillBasis] = useState<FillBasis>('paletteLoop');

    return (
      <SidebarDesignRow
        layout="stacked"
        label="Fill 1"
        visible={visible}
        onVisibleChange={setVisible}
        isActiveForRender
        inline={
          <BasisSelectInline
            title="Fill"
            basis={fillBasis}
            onBasisChange={setFillBasis}
            basisOptions={FILL_BASIS_OPTIONS}
            fullWidth
          />
        }
        popover={
          <SidebarPanelPopover title="Fill 1">
            <SidebarNumberField
              id="fill-opacity"
              label="Opacity min"
              value={0.85}
              onValueChange={() => undefined}
              inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
            />
          </SidebarPanelPopover>
        }
        actions={
          <>
            <Button type="button" variant="ghost" size="icon-sm" className="size-6" aria-label="Duplicate">
              <CopyIcon className="size-3.5" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" className="size-6" aria-label="Delete">
              <Trash2Icon className="size-3.5" />
            </Button>
          </>
        }
      />
    );
  }
};

export const ListPanel: Story = {
  name: 'List panel (multi-row)',
  render: function Render() {
    const [rows, setRows] = useState([
      { id: '1', basis: 'paletteLoop' as FillBasis, visible: true },
      { id: '2', basis: 'defined' as FillBasis, visible: true }
    ]);

    return (
      <SidebarPanelStack>
        <ListDesignPanel
          title="Fill"
          popover={
            <SidebarPanelPopover title="Fill">
              <p className="text-xs text-muted-foreground">
                Add variants with +. Each row has eye, trash, and gear.
              </p>
            </SidebarPanelPopover>
          }
          headerActions={
            <ListDesignPanelAddButton
              label="Add fill variant"
              onClick={() =>
                setRows([
                  ...rows,
                  { id: String(Date.now()), basis: 'paletteLoop' as FillBasis, visible: true }
                ])
              }
            />
          }
        >
          {rows.map((row, index) => (
            <SidebarDesignRow
              key={row.id}
              layout="stacked"
              label={`Fill ${index + 1}`}
              visible={row.visible}
              onVisibleChange={(visible) =>
                setRows(rows.map((item) => (item.id === row.id ? { ...item, visible } : item)))
              }
              isActiveForRender={index === 0 && row.visible}
              inline={
                <BasisSelectInline
                  title="Fill"
                  basis={row.basis}
                  onBasisChange={(basis) =>
                    setRows(rows.map((item) => (item.id === row.id ? { ...item, basis } : item)))
                  }
                  basisOptions={FILL_BASIS_OPTIONS}
                  fullWidth
                />
              }
              popover={
                <SidebarPanelPopover title={`Fill ${index + 1}`}>
                  <SidebarNumberField
                    id={`fill-opacity-${row.id}`}
                    label="Opacity min"
                    value={0.85}
                    onValueChange={() => undefined}
                    inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
                  />
                </SidebarPanelPopover>
              }
              actions={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-6"
                  aria-label={`Delete fill row ${row.id}`}
                  disabled={rows.length <= 1}
                  onClick={() => setRows(rows.filter((item) => item.id !== row.id))}
                >
                  <Trash2Icon className="size-3.5" />
                </Button>
              }
            />
          ))}
        </ListDesignPanel>
      </SidebarPanelStack>
    );
  }
};
