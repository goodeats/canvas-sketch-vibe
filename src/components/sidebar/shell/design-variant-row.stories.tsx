import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import type { FillBasis, StrokeBasis } from '@shared/sketch';
import { SidebarNumberField } from '../fields/sidebar-number-field';
import { SidebarSelectField } from '../fields/sidebar-select-field';
import {
  DesignRowColorValue,
  DesignRowNumberValue,
  DesignRowPopover,
  DesignRowSelect
} from '../fields/design-row-fields';
import { FILL_BASIS_OPTIONS, STROKE_BASIS_OPTIONS } from '../design-types/basis-options';
import { ListDesignPanel, ListDesignPanelAddButton } from '../shell/sidebar-design-row';
import { SidebarPanelPopover } from '../shell/sidebar-panel';
import { DesignVariantFieldGroup, DesignVariantRow } from '../shell/design-variant-row';
import { SidebarPanelStack } from '../shell/sidebar-panel-stack';
import { panelStackDecorator } from '../stories/decorators';

const meta = {
  title: 'Sidebar/Shell/Design Variant Row',
  decorators: [panelStackDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

interface FillRowState {
  id: string;
  basis: FillBasis;
  color: string;
  opacityMin: number;
  opacityMax: number;
  visible: boolean;
}

function FillVariantRow({
  row,
  index,
  rowCount,
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown
}: {
  row: FillRowState;
  index: number;
  rowCount: number;
  onChange: (next: FillRowState) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const isDefined = row.basis === 'defined';
  const opacityPct = Math.round(row.opacityMin * 100);
  const multi = rowCount > 1;

  const settingsPopover = (
    <DesignRowPopover title={`Fill ${index + 1}`}>
      {isDefined ? (
        <SidebarSelectField
          id={`fill-basis-pop-${row.id}`}
          label="Basis"
          value={row.basis}
          onValueChange={(basis) => onChange({ ...row, basis })}
          options={FILL_BASIS_OPTIONS}
        />
      ) : null}
      <SidebarNumberField
        id={`fill-opacity-min-${row.id}`}
        label="Opacity min"
        value={row.opacityMin}
        onValueChange={(opacityMin) => onChange({ ...row, opacityMin })}
        inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
      />
      <SidebarNumberField
        id={`fill-opacity-max-${row.id}`}
        label="Opacity max"
        value={row.opacityMax}
        onValueChange={(opacityMax) => onChange({ ...row, opacityMax })}
        inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
      />
    </DesignRowPopover>
  );

  const fieldGroup = (
    <DesignVariantFieldGroup
      primary={
        isDefined ? (
          <DesignRowColorValue
            id={`fill-color-${row.id}`}
            value={row.color}
            onValueChange={(color) => onChange({ ...row, color })}
          />
        ) : (
          <DesignRowSelect
            id={`fill-basis-${row.id}`}
            value={row.basis}
            onValueChange={(basis) => onChange({ ...row, basis })}
            options={FILL_BASIS_OPTIONS}
            placeholder="Fill basis"
          />
        )
      }
      secondary={
        !multi ? (
          <DesignRowNumberValue
            id={`fill-opacity-${row.id}`}
            value={opacityPct}
            onValueChange={(value) => onChange({ ...row, opacityMin: value / 100 })}
            suffix="%"
            className="w-9"
            inputProps={{ min: 0, max: 100, step: 1 }}
          />
        ) : undefined
      }
      trailing={!multi ? settingsPopover : undefined}
    />
  );

  if (!multi) {
    return fieldGroup;
  }

  return (
    <DesignVariantRow
      reorder={{
        canMoveUp: index > 0,
        canMoveDown: index < rowCount - 1,
        onMoveUp,
        onMoveDown
      }}
      visible={row.visible}
      onVisibleChange={(visible) => onChange({ ...row, visible })}
      onDelete={onDelete}
      canDelete={rowCount > 1}
      settings={settingsPopover}
      reserveSettingsSlot
    >
      {fieldGroup}
    </DesignVariantRow>
  );
}

export const PaletteBasis: Story = {
  name: 'Fill — palette basis',
  render: function Render() {
    const [row, setRow] = useState<FillRowState>({
      id: '1',
      basis: 'paletteLoop',
      color: '#692E2E',
      opacityMin: 1,
      opacityMax: 1,
      visible: true
    });

    return (
      <FillVariantRow
        row={row}
        index={0}
        rowCount={1}
        onChange={setRow}
        onDelete={() => undefined}
        onMoveUp={() => undefined}
        onMoveDown={() => undefined}
      />
    );
  }
};

export const DefinedColor: Story = {
  name: 'Fill — defined color (swatch visible)',
  render: function Render() {
    const [row, setRow] = useState<FillRowState>({
      id: '1',
      basis: 'defined',
      color: '#692E2E',
      opacityMin: 0.2,
      opacityMax: 0.2,
      visible: true
    });

    return (
      <FillVariantRow
        row={row}
        index={0}
        rowCount={1}
        onChange={setRow}
        onDelete={() => undefined}
        onMoveUp={() => undefined}
        onMoveDown={() => undefined}
      />
    );
  }
};

export const StrokeDefinedColor: Story = {
  name: 'Stroke — defined color',
  render: function Render() {
    const [basis, setBasis] = useState<StrokeBasis>('defined');
    const [color, setColor] = useState('#FFFFFF');
    const isDefined = basis === 'defined';

    return (
      <DesignVariantFieldGroup
        primary={
          isDefined ? (
            <DesignRowColorValue
              id="stroke-color"
              value={color}
              onValueChange={setColor}
            />
          ) : (
            <DesignRowSelect
              id="stroke-basis"
              value={basis}
              onValueChange={setBasis}
              options={STROKE_BASIS_OPTIONS}
              placeholder="Stroke basis"
            />
          )
        }
        reserveTrailingSlot
        trailing={(
          <DesignRowPopover title="Stroke" inline>
            {isDefined ? (
              <SidebarSelectField
                id="stroke-basis-pop"
                label="Basis"
                value={basis}
                onValueChange={setBasis}
                options={STROKE_BASIS_OPTIONS}
              />
            ) : (
              <p className="text-xs text-muted-foreground">Stroke color follows the selected basis.</p>
            )}
          </DesignRowPopover>
        )}
      />
    );
  }
};

export const MultiVariantList: Story = {
  name: 'Fill panel — multi variant',
  render: function Render() {
    const [rows, setRows] = useState<FillRowState[]>([
      {
        id: '1',
        basis: 'defined',
        color: '#692E2E',
        opacityMin: 0.2,
        opacityMax: 0.2,
        visible: false
      },
      {
        id: '2',
        basis: 'paletteRandom',
        color: '#FFFFFF',
        opacityMin: 1,
        opacityMax: 1,
        visible: true
      }
    ]);

    const updateRow = (id: string, next: FillRowState) => {
      setRows(rows.map((row) => (row.id === id ? next : row)));
    };

    const moveRow = (index: number, direction: -1 | 1) => {
      const target = index + direction;
      if (target < 0 || target >= rows.length) return;
      const next = [...rows];
      [next[index], next[target]] = [next[target], next[index]];
      setRows(next);
    };

    return (
      <SidebarPanelStack>
        <ListDesignPanel
          title="Fill"
          popover={(
            <SidebarPanelPopover title="Fill">
              <p className="text-xs text-muted-foreground">
                List panel shell: + adds rows; gear, eye, and trash appear on each variant.
              </p>
            </SidebarPanelPopover>
          )}
          headerActions={(
            <ListDesignPanelAddButton
              label="Add fill variant"
              onClick={() =>
                setRows([
                  ...rows,
                  {
                    id: String(Date.now()),
                    basis: 'paletteLoop',
                    color: '#ffffff',
                    opacityMin: 1,
                    opacityMax: 1,
                    visible: true
                  }
                ])
              }
            />
          )}
        >
          <div className="space-y-0.5">
            {rows.map((row, index) => (
              <FillVariantRow
                key={row.id}
                row={row}
                index={index}
                rowCount={rows.length}
                onChange={(next) => updateRow(row.id, next)}
                onDelete={() => setRows(rows.filter((item) => item.id !== row.id))}
                onMoveUp={() => moveRow(index, -1)}
                onMoveDown={() => moveRow(index, 1)}
              />
            ))}
          </div>
        </ListDesignPanel>
      </SidebarPanelStack>
    );
  }
};

export const SizeRow: Story = {
  name: 'Size — min / max inline',
  render: function Render() {
    const [min, setMin] = useState(2);
    const [max, setMax] = useState(5);

    return (
      <DesignVariantFieldGroup
        primary={(
          <DesignRowNumberValue
            id="size-min"
            value={min}
            onValueChange={setMin}
            suffix="%"
            className="w-12"
            inputProps={{ min: 0.01, max: 100, step: 0.1 }}
          />
        )}
        secondary={(
          <DesignRowNumberValue
            id="size-max"
            value={max}
            onValueChange={setMax}
            suffix="%"
            className="w-12"
            inputProps={{ min: 0.01, max: 100, step: 0.1 }}
          />
        )}
        trailing={(
          <DesignRowPopover title="Size">
            <p className="text-xs text-muted-foreground">Format, basis, spread…</p>
          </DesignRowPopover>
        )}
      />
    );
  }
};
