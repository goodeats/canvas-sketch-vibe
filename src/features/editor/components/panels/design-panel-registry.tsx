import { ENGINE_VERSION } from '@canvas-sketch-vibe/triangle-core/engine-info';
import { engineSupportsTone } from '@features/tone/tone-engine';
import type { LayerParamGroup, SketchDocument, SketchListItem } from '@shared/sketch';
import type { ComponentType, ReactNode } from 'react';
import {
  BackgroundDesignPanelForm,
  FillDesignPanelForm,
  FrameDesignPanelForm,
  LayoutDesignPanelForm,
  LineDesignPanelForm,
  PaletteDesignPanelForm,
  RotateDesignPanelForm,
  SizeDesignPanelForm,
  StrokeDesignPanelForm
} from './design-panel-forms';
import { LayerImagePanel } from './layer-image-panel';
import { LayerOverrideToggle } from './layer-override-toggle';
import { LayerTonePanel } from './layer-tone-panel';
import { TemplateDesignPanelForm } from './template-design-panel';
import type { ParamsPath } from './use-param-binding';

export interface DesignPanelRenderContext {
  previewSketch: SketchDocument;
  persistedSketch: SketchListItem | null;
  isLayered: boolean;
  layoutParamsPath: ParamsPath;
  sizeParamsPath: ParamsPath;
  paletteParamsPath: ParamsPath;
  fillParamsPath: ParamsPath;
  strokeParamsPath: ParamsPath;
  lineParamsPath: ParamsPath;
  rotateParamsPath: ParamsPath;
}

interface LayerScopedPanelFormProps {
  paramsPrefix: ParamsPath;
  inheritToggle?: ReactNode;
}

interface FramePanelFormProps {
  persistedSketch: SketchListItem | null;
}

interface BackgroundPanelFormProps {
  isLayered: boolean;
}

interface TonePanelFormProps {
  engineVersion: string;
  toneReady: boolean;
}

type DesignPanelComponent =
  | ComponentType<LayerScopedPanelFormProps>
  | ComponentType<FramePanelFormProps>
  | ComponentType<BackgroundPanelFormProps>
  | ComponentType<TonePanelFormProps>;

export interface DesignPanelDefinition {
  id: string;
  order: number;
  paramGroup?: LayerParamGroup;
  visible?: (ctx: DesignPanelRenderContext) => boolean;
  Component: DesignPanelComponent;
}

function layerInheritToggle(group: LayerParamGroup) {
  return <LayerOverrideToggle group={group} />;
}

export const DESIGN_PANEL_REGISTRY: DesignPanelDefinition[] = [
  {
    id: 'frame',
    order: 0,
    Component: FrameDesignPanelForm
  },
  {
    id: 'image',
    order: 0.5,
    visible: (ctx) => ctx.isLayered || ctx.previewSketch.type === 'imageTriangleMosaic',
    Component: LayerImagePanel
  },
  {
    id: 'tone',
    order: 0.55,
    visible: (ctx) => ctx.isLayered || ctx.previewSketch.type === 'imageTriangleMosaic',
    Component: LayerTonePanel
  },
  {
    id: 'layout',
    order: 1,
    paramGroup: 'layout',
    Component: LayoutDesignPanelForm
  },
  {
    id: 'template',
    order: 1.75,
    Component: TemplateDesignPanelForm
  },
  {
    id: 'size',
    order: 2,
    paramGroup: 'size',
    Component: SizeDesignPanelForm
  },
  {
    id: 'palette',
    order: 3,
    paramGroup: 'palette',
    Component: PaletteDesignPanelForm
  },
  {
    id: 'fill',
    order: 4,
    paramGroup: 'fill',
    Component: FillDesignPanelForm
  },
  {
    id: 'stroke',
    order: 5,
    paramGroup: 'stroke',
    Component: StrokeDesignPanelForm
  },
  {
    id: 'line',
    order: 6,
    paramGroup: 'line',
    Component: LineDesignPanelForm
  },
  {
    id: 'rotate',
    order: 7,
    paramGroup: 'rotate',
    Component: RotateDesignPanelForm
  },
  {
    id: 'background',
    order: 8,
    Component: BackgroundDesignPanelForm
  }
];

export function renderDesignPanel(definition: DesignPanelDefinition, ctx: DesignPanelRenderContext) {
  const inheritToggle = definition.paramGroup ? layerInheritToggle(definition.paramGroup) : undefined;

  if (definition.paramGroup) {
    const paramsPathKey = `${definition.paramGroup}ParamsPath` as keyof DesignPanelRenderContext;
    const paramsPrefix = ctx[paramsPathKey] as ParamsPath;
    const Component = definition.Component as ComponentType<LayerScopedPanelFormProps>;
    return <Component key={definition.id} paramsPrefix={paramsPrefix} inheritToggle={inheritToggle} />;
  }

  if (definition.id === 'frame') {
    const Component = definition.Component as ComponentType<FramePanelFormProps>;
    return <Component key={definition.id} persistedSketch={ctx.persistedSketch} />;
  }

  if (definition.id === 'image') {
    return <LayerImagePanel key={definition.id} persistedSketch={ctx.persistedSketch} />;
  }

  if (definition.id === 'tone') {
    return (
      <LayerTonePanel
        key={definition.id}
        engineVersion={ENGINE_VERSION}
        toneReady={engineSupportsTone(ENGINE_VERSION)}
      />
    );
  }

  if (definition.id === 'background') {
    const Component = definition.Component as ComponentType<BackgroundPanelFormProps>;
    return <Component key={definition.id} isLayered={ctx.isLayered} />;
  }

  if (definition.id === 'template') {
    return <TemplateDesignPanelForm key={definition.id} />;
  }

  return null;
}
