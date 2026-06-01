import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { CopyIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SidebarNumberField } from '../fields/SidebarNumberField';
import { SidebarPanelPopover } from '../shell/SidebarPanel';
import { SidebarPanelStack } from '../shell/SidebarPanelStack';
import { ListDesignPanel, SidebarDesignRow } from '../shell/SidebarDesignRow';
import { BasisSelectInline } from '../design-types/BasisDesignPanel';
import { FILL_BASIS_OPTIONS } from '../design-types/basisOptions';
import type { FillBasis } from '@shared/sketch';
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

export const SingleRow: Story = {
  render: function Render() {
    const [visible, setVisible] = useState(true);
    const [selected, setSelected] = useState(false);
    const [fillBasis, setFillBasis] = useState<FillBasis>('paletteLoop');

    return (
      <SidebarDesignRow
        label="Fill #1"
        visible={visible}
        onVisibleChange={setVisible}
        selected={selected}
        onSelect={() => setSelected((value) => !value)}
        reorderable
        inline={(
          <BasisSelectInline
            title="Fill"
            basis={fillBasis}
            onBasisChange={setFillBasis}
            basisOptions={FILL_BASIS_OPTIONS}
          />
        )}
        popover={(
          <SidebarPanelPopover title="Fill #1">
            <p className="text-xs text-muted-foreground">Secondary fill settings for this design row.</p>
          </SidebarPanelPopover>
        )}
        actions={(
          <>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Duplicate fill row">
              <CopyIcon className="size-3.5" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Delete fill row">
              <Trash2Icon className="size-3.5" />
            </Button>
          </>
        )}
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
    const [selectedId, setSelectedId] = useState('1');

    return (
      <SidebarPanelStack>
        <ListDesignPanel
          title="Fill designs"
          footer={(
            <Button type="button" variant="outline" size="sm" onClick={() => setRows([...rows, { id: String(rows.length + 1), basis: 'random', visible: true }])}>
              Add fill row
            </Button>
          )}
        >
          {rows.map((row) => (
            <SidebarDesignRow
              key={row.id}
              label={`Fill #${row.id}`}
              visible={row.visible}
              onVisibleChange={(visible) => setRows(rows.map((item) => (item.id === row.id ? { ...item, visible } : item)))}
              selected={selectedId === row.id}
              onSelect={() => setSelectedId(row.id)}
              reorderable
              inline={(
                <BasisSelectInline
                  title="Fill"
                  basis={row.basis}
                  onBasisChange={(basis) => setRows(rows.map((item) => (item.id === row.id ? { ...item, basis } : item)))}
                  basisOptions={FILL_BASIS_OPTIONS}
                />
              )}
              popover={(
                <SidebarPanelPopover title={`Fill #${row.id}`}>
                  <SidebarNumberField
                    id={`fill-opacity-${row.id}`}
                    label="Opacity min"
                    value={0.85}
                    onValueChange={() => undefined}
                    inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
                  />
                </SidebarPanelPopover>
              )}
              actions={(
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete fill row ${row.id}`}
                  onClick={() => setRows(rows.filter((item) => item.id !== row.id))}
                >
                  <Trash2Icon className="size-3.5" />
                </Button>
              )}
            />
          ))}
        </ListDesignPanel>
      </SidebarPanelStack>
    );
  }
};
