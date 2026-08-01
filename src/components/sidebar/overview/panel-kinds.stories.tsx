import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import type { FillBasis } from '@shared/sketch';
import {
  DesignRowChrome,
  DesignRowColorValue,
  DesignRowNumberValue,
  DesignRowPopover,
  DesignRowSelect,
  DesignVariantFieldGroup,
  DesignVariantRow,
  FrameDesignPanel,
  ListDesignPanel,
  ListDesignPanelAddButton,
  SidebarInheritToggle,
  SidebarPanel,
  SidebarPanelStack,
  SidebarSelectField,
  type DesignRowChromeContext
} from '@/components/sidebar';
import { FILL_BASIS_OPTIONS } from '../design-types/basis-options';
import { INSPECTOR_ROW_H, inspectorRowInputClass } from '../inspector-row-surface';
import { panelStackDecorator } from '../stories/decorators';
import { cn } from '@/lib/utils';

const meta = {
  title: 'Sidebar/Overview/Panel Kinds',
  decorators: [panelStackDecorator],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Visual contract for the three inspector panel kinds. New UI must pick A, B, or C — not invent a fourth layout.'
      }
    }
  }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function singleRowContext(): DesignRowChromeContext {
  return {
    rowCount: 1,
    row: { visible: true },
    canMoveUp: false,
    canMoveDown: false,
    onMoveUp: () => undefined,
    onMoveDown: () => undefined,
    onVisibleChange: () => undefined,
    onDelete: () => undefined,
    canDelete: false
  };
}

/** A · Sketch-level — Frame / Template / Background. No Link. No Plus. */
export const SketchLevel: Story = {
  name: 'A · Sketch-level',
  render: function Render() {
    const [width, setWidth] = useState(1080);
    const [height, setHeight] = useState(1920);
    const [top, setTop] = useState('#120f1c');
    const [bottom, setBottom] = useState('#1a1628');

    return (
      <SidebarPanelStack>
        <FrameDesignPanel
          canvasWidth={width}
          onCanvasWidthChange={setWidth}
          canvasHeight={height}
          onCanvasHeightChange={setHeight}
        />
        <SidebarPanel title="Template">
          <DesignVariantFieldGroup
            className="w-full min-w-0"
            primary={(
              <DesignRowSelect
                id="kind-template"
                value="equilateral"
                onValueChange={() => undefined}
                options={[{ value: 'equilateral', label: 'Equilateral' }]}
              />
            )}
            trailing={(
              <DesignRowPopover title="Template" inline>
                <p className="text-xs text-muted-foreground">Description and Edit in Templates live in the gear.</p>
              </DesignRowPopover>
            )}
          />
        </SidebarPanel>
        <SidebarPanel title="Background">
          <DesignVariantFieldGroup
            className="w-full min-w-0"
            primary={<DesignRowColorValue id="kind-bg-top" prefix="Top" value={top} onValueChange={setTop} />}
            secondary={(
              <DesignRowColorValue id="kind-bg-bottom" prefix="Bottom" value={bottom} onValueChange={setBottom} />
            )}
          />
        </SidebarPanel>
      </SidebarPanelStack>
    );
  }
};

/** B · Design type — ListDesignPanel + DesignRowChrome (single or multi). */
export const DesignType: Story = {
  name: 'B · Design type',
  render: function Render() {
    const [inherited, setInherited] = useState(false);
    const [basis, setBasis] = useState<FillBasis>('paletteLoop');
    const [opacity, setOpacity] = useState(95);
    const [rows, setRows] = useState([
      { id: '1', basis: 'defined' as FillBasis, color: '#ff6b35', visible: true },
      { id: '2', basis: 'paletteLoop' as FillBasis, color: '#004e89', visible: true }
    ]);

    return (
      <SidebarPanelStack>
        <ListDesignPanel
          title="Fill (single)"
          inheritToggle={<SidebarInheritToggle inherited={inherited} onToggle={setInherited} />}
          headerActions={<ListDesignPanelAddButton label="Add fill variant" onClick={() => undefined} />}
        >
          <DesignRowChrome
            context={singleRowContext()}
            primary={(
              <DesignRowSelect
                id="kind-fill-basis"
                value={basis}
                onValueChange={setBasis}
                options={FILL_BASIS_OPTIONS}
                placeholder="Fill basis"
              />
            )}
            secondary={(
              <DesignRowNumberValue
                id="kind-fill-opacity"
                value={opacity}
                onValueChange={setOpacity}
                suffix="%"
                inputProps={{ min: 0, max: 100, step: 1 }}
              />
            )}
            popover={(
              <DesignRowPopover title="Fill">
                <SidebarSelectField
                  id="kind-fill-basis-pop"
                  label="Basis"
                  value={basis}
                  onValueChange={setBasis}
                  options={FILL_BASIS_OPTIONS}
                />
              </DesignRowPopover>
            )}
          />
        </ListDesignPanel>

        <ListDesignPanel
          title="Fill (multi)"
          inheritToggle={<SidebarInheritToggle inherited={inherited} onToggle={setInherited} />}
          headerActions={(
            <ListDesignPanelAddButton
              label="Add fill variant"
              onClick={() =>
                setRows((prev) => [
                  ...prev,
                  { id: String(prev.length + 1), basis: 'paletteLoop', color: '#f7f2ea', visible: true }
                ])
              }
            />
          )}
        >
          {rows.map((row, index) => (
            <DesignRowChrome
              key={row.id}
              context={{
                rowCount: rows.length,
                row: { visible: row.visible },
                canMoveUp: index > 0,
                canMoveDown: index < rows.length - 1,
                onMoveUp: () =>
                  setRows((prev) => {
                    if (index === 0) return prev;
                    const next = [...prev];
                    [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                    return next;
                  }),
                onMoveDown: () =>
                  setRows((prev) => {
                    if (index >= prev.length - 1) return prev;
                    const next = [...prev];
                    [next[index], next[index + 1]] = [next[index + 1]!, next[index]!];
                    return next;
                  }),
                onVisibleChange: (visible) =>
                  setRows((prev) => prev.map((entry) => (entry.id === row.id ? { ...entry, visible } : entry))),
                onDelete: () => setRows((prev) => prev.filter((entry) => entry.id !== row.id)),
                canDelete: rows.length > 1
              }}
              primary={
                row.basis === 'defined' ? (
                  <DesignRowColorValue
                    id={`kind-multi-color-${row.id}`}
                    value={row.color}
                    onValueChange={(color) =>
                      setRows((prev) => prev.map((entry) => (entry.id === row.id ? { ...entry, color } : entry)))
                    }
                  />
                ) : (
                  <DesignRowSelect
                    id={`kind-multi-basis-${row.id}`}
                    value={row.basis}
                    onValueChange={(nextBasis) =>
                      setRows((prev) =>
                        prev.map((entry) => (entry.id === row.id ? { ...entry, basis: nextBasis } : entry))
                      )
                    }
                    options={FILL_BASIS_OPTIONS}
                    placeholder="Fill basis"
                  />
                )
              }
              popover={(
                <DesignRowPopover title={`Fill ${index + 1}`}>
                  <SidebarSelectField
                    id={`kind-multi-basis-pop-${row.id}`}
                    label="Basis"
                    value={row.basis}
                    onValueChange={(nextBasis) =>
                      setRows((prev) =>
                        prev.map((entry) => (entry.id === row.id ? { ...entry, basis: nextBasis } : entry))
                      )
                    }
                    options={FILL_BASIS_OPTIONS}
                  />
                </DesignRowPopover>
              )}
            />
          ))}
        </ListDesignPanel>
      </SidebarPanelStack>
    );
  }
};

/** C · Entity list — named rows with eye/trash (Layers / Images). */
export const EntityList: Story = {
  name: 'C · Entity list',
  render: function Render() {
    const [layers, setLayers] = useState([
      { id: '1', name: 'Layer 1', visible: true },
      { id: '2', name: 'red 2', visible: true }
    ]);
    const [activeLayerId, setActiveLayerId] = useState('1');

    return (
      <SidebarPanelStack>
        <SidebarPanel
          title="Layers"
          headerActions={(
            <ListDesignPanelAddButton
              label="Add layer"
              onClick={() => {
                const id = String(layers.length + 1);
                setLayers((prev) => [...prev, { id, name: `Layer ${id}`, visible: true }]);
                setActiveLayerId(id);
              }}
            />
          )}
        >
          <div className="flex w-full flex-col gap-1">
            {layers.map((layer, index) => {
              const isActive = layer.id === activeLayerId;
              return (
                <DesignVariantRow
                  key={layer.id}
                  className={cn(isActive && 'rounded-md bg-primary/5 px-0.5')}
                  reorder={{
                    canMoveUp: index > 0,
                    canMoveDown: index < layers.length - 1,
                    onMoveUp: () =>
                      setLayers((prev) => {
                        if (index === 0) return prev;
                        const next = [...prev];
                        [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                        return next;
                      }),
                    onMoveDown: () =>
                      setLayers((prev) => {
                        if (index >= prev.length - 1) return prev;
                        const next = [...prev];
                        [next[index], next[index + 1]] = [next[index + 1]!, next[index]!];
                        return next;
                      })
                  }}
                  visible={layer.visible}
                  onVisibleChange={(visible) =>
                    setLayers((prev) => prev.map((entry) => (entry.id === layer.id ? { ...entry, visible } : entry)))
                  }
                  onDelete={() => {
                    if (layers.length <= 1) return;
                    setLayers((prev) => prev.filter((entry) => entry.id !== layer.id));
                    if (activeLayerId === layer.id) {
                      setActiveLayerId(layers.find((entry) => entry.id !== layer.id)?.id ?? '1');
                    }
                  }}
                  canDelete={layers.length > 1}
                  actionsRailClassName="w-[3rem]"
                >
                  <DesignVariantFieldGroup
                    className={cn(isActive && 'border-primary/40')}
                    primary={(
                      <input
                        value={layer.name}
                        onChange={(event) =>
                          setLayers((prev) =>
                            prev.map((entry) =>
                              entry.id === layer.id ? { ...entry, name: event.target.value } : entry
                            )
                          )
                        }
                        onFocus={() => setActiveLayerId(layer.id)}
                        className={cn(INSPECTOR_ROW_H, inspectorRowInputClass, 'min-w-0 flex-1 px-2')}
                        aria-label={`Layer name for ${layer.name}`}
                      />
                    )}
                  />
                </DesignVariantRow>
              );
            })}
          </div>
        </SidebarPanel>
      </SidebarPanelStack>
    );
  }
};
