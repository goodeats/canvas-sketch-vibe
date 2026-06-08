import { useEffect, useState } from 'react';
import { ChevronsDownUpIcon, PlusIcon } from 'lucide-react';
import type { CircumcircleWalkDetection, TemplateDrawCommandType, TemplateDrawStep, TemplateLayer } from '@shared/templates';
import {
  createTemplateDrawStep,
  formatCircumcircleWalkSummary,
  isCircumcirclePolygonSteps,
  moveTemplateDrawStep
} from '@shared/templates';
import {
  DesignRowNumberValue,
  DesignRowPopover,
  DesignRowSelect,
  DesignVariantFieldGroup,
  DesignVariantRow,
  ListDesignPanel,
  SidebarNumberField,
  SidebarPanel,
  SidebarSelectField
} from '@/components/sidebar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const COMMAND_OPTIONS: { value: TemplateDrawCommandType; label: string }[] = [
  { value: 'lineTo', label: '.lineTo' },
  { value: 'rotate', label: '.rotate' },
  { value: 'moveTo', label: '.moveTo' },
  { value: 'lineToAbs', label: '.lineToAbs' },
  { value: 'bezierTo', label: '.bezierTo' },
  { value: 'closePath', label: '.closePath' }
];

const Y_FACTOR_OPTIONS = [
  { value: '1', label: 'radius' },
  { value: 'inset', label: 'inset' }
] as const;

function formatStepSummary(step: TemplateDrawStep): string {
  if (step.type === 'lineTo') {
    const yLabel = step.yFactor === 'inset' ? 'inset' : String(step.yFactor ?? 1);
    return `(${step.x ?? 0}, -${yLabel})`;
  }

  if (step.type === 'moveTo' || step.type === 'lineToAbs') {
    return `(${step.x ?? 0}, ${step.y ?? 0})`;
  }

  if (step.type === 'bezierTo') {
    return `→ (${step.x ?? 0}, ${step.y ?? 0})`;
  }

  if (step.type === 'rotate') {
    const deg = ((step.angleRad ?? 0) * 180) / Math.PI;
    return `${deg.toFixed(1)}°`;
  }

  return '';
}

interface TemplateStepRowProps {
  step: TemplateDrawStep;
  index: number;
  rowCount: number;
  inset: number;
  highlighted?: boolean;
  onHighlight?: () => void;
  onClearHighlight?: () => void;
  onChange: (step: TemplateDrawStep) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

function TemplateStepRow({
  step,
  index,
  rowCount,
  inset,
  highlighted = false,
  onHighlight,
  onClearHighlight,
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown
}: TemplateStepRowProps) {
  const multi = rowCount > 1;
  const summary = formatStepSummary(step);
  const hoverHandlers = {
    onMouseEnter: onHighlight,
    onMouseLeave: onClearHighlight
  };
  const rowClassName = cn(
    highlighted && 'rounded-md bg-primary/10 ring-1 ring-primary/30'
  );

  const primary = (
    <DesignRowSelect
      id={`template-step-type-${step.id}`}
      value={step.type}
      onValueChange={(type) => {
        const next = createTemplateDrawStep(type, step.id);
        onChange({ ...next, visible: step.visible });
      }}
      options={COMMAND_OPTIONS}
    />
  );

  const secondary =
    step.type === 'closePath' ? undefined : (
      <span className="truncate px-1 text-xs tabular-nums text-muted-foreground">{summary}</span>
    );

  const popover = (
    <DesignRowPopover title={`Step ${index + 1}`}>
      {step.type === 'lineTo' ? (
        <>
          <SidebarNumberField
            id={`template-step-x-${step.id}`}
            label="x"
            value={step.x ?? 0}
            onValueChange={(x) => onChange({ ...step, x })}
            compact
          />
          <SidebarSelectField
            id={`template-step-y-${step.id}`}
            label="y factor"
            value={step.yFactor === 'inset' ? 'inset' : '1'}
            onValueChange={(value) =>
              onChange({
                ...step,
                yFactor: value === 'inset' ? 'inset' : Number(value)
              })
            }
            options={[
              ...Y_FACTOR_OPTIONS,
              ...(typeof step.yFactor === 'number' && step.yFactor !== 1
                ? [{ value: String(step.yFactor), label: String(step.yFactor) }]
                : [])
            ]}
          />
          {typeof step.yFactor === 'number' && step.yFactor !== 1 ? (
            <SidebarNumberField
              id={`template-step-y-custom-${step.id}`}
              label="Custom y factor"
              value={step.yFactor}
              onValueChange={(yFactor) => onChange({ ...step, yFactor })}
              compact
              inputProps={{ step: 0.01, min: 0, max: 2 }}
            />
          ) : null}
          <p className="text-[11px] text-muted-foreground">
            Draws to (x, -radius × factor). Inset uses layer inset ({inset}).
          </p>
        </>
      ) : null}
      {step.type === 'rotate' ? (
        <>
          <SidebarNumberField
            id={`template-step-rad-${step.id}`}
            label="Radians"
            value={step.angleRad ?? 0}
            onValueChange={(angleRad) => onChange({ ...step, angleRad })}
            compact
            inputProps={{ step: 0.01 }}
          />
          <DesignRowNumberValue
            id={`template-step-deg-${step.id}`}
            value={Math.round(((step.angleRad ?? 0) * 180) / Math.PI)}
            onValueChange={(deg) => onChange({ ...step, angleRad: (deg * Math.PI) / 180 })}
            suffix="°"
            inputProps={{ step: 1 }}
          />
        </>
      ) : null}
      {step.type === 'closePath' ? (
        <p className="text-xs text-muted-foreground">Closes the current subpath.</p>
      ) : null}
      {step.type === 'moveTo' || step.type === 'lineToAbs' ? (
        <>
          <SidebarNumberField
            id={`template-step-x-${step.id}`}
            label="x"
            value={step.x ?? 0}
            onValueChange={(x) => onChange({ ...step, x })}
            compact
            inputProps={{ step: 0.01 }}
          />
          <SidebarNumberField
            id={`template-step-y-${step.id}`}
            label="y"
            value={step.y ?? 0}
            onValueChange={(y) => onChange({ ...step, y })}
            compact
            inputProps={{ step: 0.01 }}
          />
          <p className="text-[11px] text-muted-foreground">
            Absolute point in circumradius units (actual = value × size ÷ √3).
          </p>
        </>
      ) : null}
      {step.type === 'bezierTo' ? (
        <>
          <SidebarNumberField
            id={`template-step-cp1x-${step.id}`}
            label="cp1 x"
            value={step.cp1x ?? 0}
            onValueChange={(cp1x) => onChange({ ...step, cp1x })}
            compact
            inputProps={{ step: 0.01 }}
          />
          <SidebarNumberField
            id={`template-step-cp1y-${step.id}`}
            label="cp1 y"
            value={step.cp1y ?? 0}
            onValueChange={(cp1y) => onChange({ ...step, cp1y })}
            compact
            inputProps={{ step: 0.01 }}
          />
          <SidebarNumberField
            id={`template-step-cp2x-${step.id}`}
            label="cp2 x"
            value={step.cp2x ?? 0}
            onValueChange={(cp2x) => onChange({ ...step, cp2x })}
            compact
            inputProps={{ step: 0.01 }}
          />
          <SidebarNumberField
            id={`template-step-cp2y-${step.id}`}
            label="cp2 y"
            value={step.cp2y ?? 0}
            onValueChange={(cp2y) => onChange({ ...step, cp2y })}
            compact
            inputProps={{ step: 0.01 }}
          />
          <SidebarNumberField
            id={`template-step-x-${step.id}`}
            label="end x"
            value={step.x ?? 0}
            onValueChange={(x) => onChange({ ...step, x })}
            compact
            inputProps={{ step: 0.01 }}
          />
          <SidebarNumberField
            id={`template-step-y-${step.id}`}
            label="end y"
            value={step.y ?? 0}
            onValueChange={(y) => onChange({ ...step, y })}
            compact
            inputProps={{ step: 0.01 }}
          />
        </>
      ) : null}
    </DesignRowPopover>
  );

  if (!multi) {
    return (
      <div className={rowClassName} {...hoverHandlers}>
        <DesignVariantFieldGroup
          primary={primary}
          secondary={secondary}
          trailing={popover}
        />
      </div>
    );
  }

  return (
    <div className={rowClassName} {...hoverHandlers}>
      <DesignVariantRow
        reorder={{
          canMoveUp: index > 0,
          canMoveDown: index < rowCount - 1,
          onMoveUp: onMoveUp,
          onMoveDown: onMoveDown
        }}
        visible={step.visible}
        onVisibleChange={(visible) => onChange({ ...step, visible })}
        onDelete={onDelete}
        canDelete={rowCount > 1}
        settings={popover}
        reserveSettingsSlot
      >
        <DesignVariantFieldGroup primary={primary} secondary={secondary} />
      </DesignVariantRow>
    </div>
  );
}

interface TemplateStepsPanelProps {
  layer: TemplateLayer;
  onLayerChange: (layer: TemplateLayer) => void;
  circumcircleWalk?: CircumcircleWalkDetection | null;
  highlightedStepIndex?: number | null;
  onHighlightedStepIndexChange?: (index: number | null) => void;
}

export function TemplateStepsPanel({
  layer,
  onLayerChange,
  circumcircleWalk = null,
  highlightedStepIndex = null,
  onHighlightedStepIndexChange
}: TemplateStepsPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const collapsed = circumcircleWalk !== null && !expanded;

  useEffect(() => {
    if (!circumcircleWalk) {
      setExpanded(true);
    }
  }, [circumcircleWalk, layer.id]);

  const updateStep = (index: number, step: TemplateDrawStep) => {
    const steps = [...layer.steps];
    steps[index] = step;
    const nextLayer = { ...layer, steps };

    if (
      circumcircleWalk?.kind === 'polygon' &&
      !isCircumcirclePolygonSteps(steps, layer.sides)
    ) {
      setExpanded(true);
    }

    onLayerChange(nextLayer);
  };

  const deleteStep = (index: number) => {
    setExpanded(true);
    onLayerChange({
      ...layer,
      steps: layer.steps.filter((_, stepIndex) => stepIndex !== index)
    });
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    onLayerChange({
      ...layer,
      steps: moveTemplateDrawStep(layer.steps, index, direction)
    });
  };

  const addStep = (type: TemplateDrawCommandType = 'lineTo') => {
    setExpanded(true);
    onLayerChange({
      ...layer,
      steps: [...layer.steps, createTemplateDrawStep(type)]
    });
  };

  if (collapsed && circumcircleWalk) {
    const walkLabel = circumcircleWalk.kind === 'star' ? 'Star walk' : 'Circumcircle walk';

    return (
      <SidebarPanel
        title="Path"
        headerActions={(
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6 text-muted-foreground hover:text-foreground"
            aria-label="Expand draw steps"
            title="Expand draw steps"
            onClick={() => setExpanded(true)}
          >
            <ChevronsDownUpIcon className="size-3.5" />
          </Button>
        )}
      >
        <div className="px-2 pb-2">
          <DesignVariantFieldGroup
            primary={(
              <span className="truncate px-2 text-xs tabular-nums text-muted-foreground">
                {walkLabel} · {formatCircumcircleWalkSummary(circumcircleWalk, layer.inset)}
              </span>
            )}
          />
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            Steps collapse while the path matches the circumcircle model. Expand to edit individual
            commands.
          </p>
        </div>
      </SidebarPanel>
    );
  }

  return (
    <ListDesignPanel
      title="Draw steps"
      headerActions={(
        <>
          {circumcircleWalk ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-6 text-muted-foreground hover:text-foreground"
              aria-label="Collapse circumcircle walk"
              title="Collapse circumcircle walk"
              onClick={() => setExpanded(false)}
            >
              <ChevronsDownUpIcon className="size-3.5" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={cn('size-6 text-muted-foreground hover:text-foreground')}
            aria-label="Add draw step"
            title="Add draw step"
            onClick={() => addStep('lineTo')}
          >
            <PlusIcon className="size-3.5" />
          </Button>
        </>
      )}
      footer={(
        <div className="flex flex-wrap gap-1">
          {COMMAND_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => addStep(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      )}
    >
      <div className="space-y-0.5">
        {layer.steps.map((step, index) => (
          <TemplateStepRow
            key={step.id}
            step={step}
            index={index}
            rowCount={layer.steps.length}
            inset={layer.inset}
            highlighted={highlightedStepIndex === index}
            onHighlight={() => onHighlightedStepIndexChange?.(index)}
            onClearHighlight={() => onHighlightedStepIndexChange?.(null)}
            onChange={(next) => updateStep(index, next)}
            onDelete={() => deleteStep(index)}
            onMoveUp={() => moveStep(index, -1)}
            onMoveDown={() => moveStep(index, 1)}
          />
        ))}
      </div>
    </ListDesignPanel>
  );
}
