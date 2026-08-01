import { useState } from 'react';
import type { FillBasis, LayoutStyle, RotateBasis, StrokeBasis } from '@shared/sketch';
import { TRIANGLE_TEMPLATE_EXAMPLES } from '@shared/templates';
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
  SidebarNumberField,
  SidebarPanel,
  SidebarPanelStack,
  SidebarSelectField,
  BackgroundDesignPanel
} from '@/components/sidebar';
import type { DesignRowChromeContext } from '@/components/sidebar';
import { FILL_BASIS_OPTIONS, LAYOUT_STYLE_OPTIONS, ROTATE_BASIS_GROUPS, STROKE_BASIS_OPTIONS } from '../design-types/basis-options';
import { INSPECTOR_ROW_H, inspectorRowInputClass } from '../inspector-row-surface';
import { cn } from '@/lib/utils';

export interface DesignSidebarStackDemoProps {
  showLayeredBackground?: boolean;
}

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

/** Interactive full inspector stack using production row grammar (A/B/C). */
export function DesignSidebarStackDemo({ showLayeredBackground = true }: DesignSidebarStackDemoProps) {
  const [canvasWidth, setCanvasWidth] = useState(1080);
  const [canvasHeight, setCanvasHeight] = useState(1920);
  const [templateId, setTemplateId] = useState(TRIANGLE_TEMPLATE_EXAMPLES[0]?.id ?? 'equilateral');
  const [triangleCount, setTriangleCount] = useState(72);
  const [layoutStyle, setLayoutStyle] = useState<LayoutStyle>('random');
  const [sizeMin, setSizeMin] = useState(32);
  const [sizeMax, setSizeMax] = useState(88);
  const [fillBasis, setFillBasis] = useState<FillBasis>('paletteLoop');
  const [opacityPct, setOpacityPct] = useState(95);
  const [strokeBasis, setStrokeBasis] = useState<StrokeBasis>('defined');
  const [strokeColor, setStrokeColor] = useState('#0F172A');
  const [lineWidth, setLineWidth] = useState(0);
  const [rotateBasis, setRotateBasis] = useState<RotateBasis>('random');
  const [rotateMax, setRotateMax] = useState(360);
  const [bgTop, setBgTop] = useState('#120f1c');
  const [bgBottom, setBgBottom] = useState('#1a1628');
  const [accentColor, setAccentColor] = useState('#ff6b35');
  const [inherited, setInherited] = useState(false);
  const [layers, setLayers] = useState([
    { id: '1', name: 'Layer 1', visible: true },
    { id: '2', name: 'red 2', visible: true }
  ]);
  const [activeLayerId, setActiveLayerId] = useState('1');

  const inheritToggle = <SidebarInheritToggle inherited={inherited} onToggle={setInherited} />;
  const selectedTemplate = TRIANGLE_TEMPLATE_EXAMPLES.find((example) => example.id === templateId);
  const strokeDefined = strokeBasis === 'defined';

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

      <FrameDesignPanel
        canvasWidth={canvasWidth}
        onCanvasWidthChange={setCanvasWidth}
        canvasHeight={canvasHeight}
        onCanvasHeightChange={setCanvasHeight}
      />

      <ListDesignPanel
        title="Layout"
        inheritToggle={inheritToggle}
        headerActions={<ListDesignPanelAddButton label="Add layout variant" onClick={() => undefined} />}
      >
        <DesignRowChrome
          context={singleRowContext()}
          primary={(
            <DesignRowNumberValue
              id="demo-layout-count"
              value={triangleCount}
              onValueChange={setTriangleCount}
              inputProps={{ min: 1, step: 1 }}
            />
          )}
          popover={(
            <DesignRowPopover title="Layout">
              <SidebarSelectField
                id="demo-layout-style"
                label="Style"
                value={layoutStyle}
                onValueChange={setLayoutStyle}
                options={LAYOUT_STYLE_OPTIONS}
              />
            </DesignRowPopover>
          )}
        />
      </ListDesignPanel>

      <SidebarPanel title="Template">
        <DesignVariantFieldGroup
          className="w-full min-w-0"
          primary={(
            <DesignRowSelect
              id="demo-template"
              value={templateId}
              onValueChange={setTemplateId}
              options={TRIANGLE_TEMPLATE_EXAMPLES.map((example) => ({
                value: example.id,
                label: example.name
              }))}
              placeholder="Shape template"
            />
          )}
          trailing={(
            <DesignRowPopover title="Template" inline>
              {selectedTemplate ? (
                <p className="text-xs leading-relaxed text-muted-foreground">{selectedTemplate.description}</p>
              ) : null}
            </DesignRowPopover>
          )}
        />
      </SidebarPanel>

      <ListDesignPanel
        title="Size"
        inheritToggle={inheritToggle}
        headerActions={<ListDesignPanelAddButton label="Add size variant" onClick={() => undefined} />}
      >
        <DesignRowChrome
          context={singleRowContext()}
          primary={(
            <DesignRowNumberValue
              id="demo-size-min"
              value={sizeMin}
              onValueChange={setSizeMin}
              suffix="%"
              inputProps={{ min: 0.01, max: 100, step: 0.1 }}
            />
          )}
          secondary={(
            <DesignRowNumberValue
              id="demo-size-max"
              value={sizeMax}
              onValueChange={setSizeMax}
              suffix="%"
              inputProps={{ min: 0.01, max: 100, step: 0.1 }}
            />
          )}
          popover={(
            <DesignRowPopover title="Size">
              <p className="text-xs text-muted-foreground">Format and basis live in the gear popover.</p>
            </DesignRowPopover>
          )}
        />
      </ListDesignPanel>

      <ListDesignPanel
        title="Fill"
        inheritToggle={inheritToggle}
        headerActions={<ListDesignPanelAddButton label="Add fill variant" onClick={() => undefined} />}
      >
        <DesignRowChrome
          context={singleRowContext()}
          primary={(
            <DesignRowSelect
              id="demo-fill-basis"
              value={fillBasis}
              onValueChange={setFillBasis}
              options={FILL_BASIS_OPTIONS}
              placeholder="Fill basis"
            />
          )}
          secondary={(
            <DesignRowNumberValue
              id="demo-fill-opacity"
              value={opacityPct}
              onValueChange={setOpacityPct}
              suffix="%"
              inputProps={{ min: 0, max: 100, step: 1 }}
            />
          )}
          popover={(
            <DesignRowPopover title="Fill">
              <SidebarNumberField
                id="demo-fill-opacity-min"
                label="Opacity min"
                value={opacityPct / 100}
                onValueChange={(value) => setOpacityPct(Math.round(value * 100))}
                inputProps={{ type: 'number', step: '0.01', min: 0, max: 1 }}
              />
            </DesignRowPopover>
          )}
        />
      </ListDesignPanel>

      <ListDesignPanel
        title="Stroke"
        inheritToggle={inheritToggle}
        headerActions={<ListDesignPanelAddButton label="Add stroke variant" onClick={() => undefined} />}
      >
        <DesignRowChrome
          context={singleRowContext()}
          primary={
            strokeDefined ? (
              <DesignRowColorValue
                id="demo-stroke-color"
                value={strokeColor}
                onValueChange={setStrokeColor}
              />
            ) : (
              <DesignRowSelect
                id="demo-stroke-basis"
                value={strokeBasis}
                onValueChange={setStrokeBasis}
                options={STROKE_BASIS_OPTIONS}
                placeholder="Stroke basis"
              />
            )
          }
          popover={(
            <DesignRowPopover title="Stroke">
              {strokeDefined ? (
                <SidebarSelectField
                  id="demo-stroke-basis-pop"
                  label="Basis"
                  value={strokeBasis}
                  onValueChange={setStrokeBasis}
                  options={STROKE_BASIS_OPTIONS}
                />
              ) : (
                <p className="text-xs text-muted-foreground">Stroke color follows the selected basis.</p>
              )}
            </DesignRowPopover>
          )}
        />
      </ListDesignPanel>

      <ListDesignPanel
        title="Line"
        inheritToggle={inheritToggle}
        headerActions={<ListDesignPanelAddButton label="Add line variant" onClick={() => undefined} />}
      >
        <DesignRowChrome
          context={singleRowContext()}
          primary={(
            <DesignRowNumberValue
              id="demo-line-width"
              value={lineWidth}
              onValueChange={setLineWidth}
              suffix="%"
              inputProps={{ min: 0, max: 100, step: 0.5 }}
            />
          )}
          popover={(
            <DesignRowPopover title="Line">
              <p className="text-xs text-muted-foreground">Format and basis live in the gear popover.</p>
            </DesignRowPopover>
          )}
        />
      </ListDesignPanel>

      <ListDesignPanel
        title="Rotate"
        inheritToggle={inheritToggle}
        headerActions={<ListDesignPanelAddButton label="Add rotate variant" onClick={() => undefined} />}
      >
        <DesignRowChrome
          context={singleRowContext()}
          primary={(
            <DesignRowSelect
              id="demo-rotate-basis"
              value={rotateBasis}
              onValueChange={setRotateBasis}
              options={ROTATE_BASIS_GROUPS}
              placeholder="Rotate basis"
            />
          )}
          secondary={(
            <DesignRowNumberValue
              id="demo-rotate-max"
              value={rotateMax}
              onValueChange={setRotateMax}
              suffix="°"
              inputProps={{ min: 0, max: 360, step: 1 }}
            />
          )}
          popover={(
            <DesignRowPopover title="Rotate">
              <p className="text-xs text-muted-foreground">Rotation list and advanced basis live here.</p>
            </DesignRowPopover>
          )}
        />
      </ListDesignPanel>

      <BackgroundDesignPanel
        backgroundTop={bgTop}
        onBackgroundTopChange={setBgTop}
        backgroundBottom={bgBottom}
        onBackgroundBottomChange={setBgBottom}
        accentColor={accentColor}
        onAccentColorChange={setAccentColor}
        showLayeredControls={showLayeredBackground}
        driftSpeed={0.002}
        onDriftSpeedChange={() => undefined}
        ambientLight={0.45}
        onAmbientLightChange={() => undefined}
        keyLightIntensity={1.1}
        onKeyLightIntensityChange={() => undefined}
        fillLightIntensity={0.35}
        onFillLightIntensityChange={() => undefined}
        fogNear={40}
        onFogNearChange={() => undefined}
        fogFar={220}
        onFogFarChange={() => undefined}
      />
    </SidebarPanelStack>
  );
}
