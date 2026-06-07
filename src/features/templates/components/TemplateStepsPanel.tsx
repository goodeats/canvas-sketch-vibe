import { PlusIcon } from 'lucide-react';
import type { TemplateDocument, TemplateDrawCommandType, TemplateDrawStep } from '@shared/templates';
import { createTemplateDrawStep, moveTemplateDrawStep } from '@shared/templates';
import {
  DesignRowNumberValue,
  DesignRowPopover,
  DesignRowSelect,
  DesignVariantFieldGroup,
  DesignVariantRow,
  ListDesignPanel,
  SidebarNumberField,
  SidebarSelectField
} from '@/components/sidebar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const COMMAND_OPTIONS: { value: TemplateDrawCommandType; label: string }[] = [
  { value: 'lineTo', label: '.lineTo' },
  { value: 'rotate', label: '.rotate' },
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
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown
}: TemplateStepRowProps) {
  const multi = rowCount > 1;
  const summary = formatStepSummary(step);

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
            Draws to (x, -radius × factor). Inset uses document inset ({inset}).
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
    </DesignRowPopover>
  );

  if (!multi) {
    return (
      <DesignVariantFieldGroup
        primary={primary}
        secondary={secondary}
        trailing={popover}
      />
    );
  }

  return (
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
  );
}

interface TemplateStepsPanelProps {
  document: TemplateDocument;
  onChange: (document: TemplateDocument) => void;
}

export function TemplateStepsPanel({ document, onChange }: TemplateStepsPanelProps) {
  const updateStep = (index: number, step: TemplateDrawStep) => {
    const steps = [...document.steps];
    steps[index] = step;
    onChange({ ...document, steps });
  };

  const deleteStep = (index: number) => {
    onChange({
      ...document,
      steps: document.steps.filter((_, stepIndex) => stepIndex !== index)
    });
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    onChange({
      ...document,
      steps: moveTemplateDrawStep(document.steps, index, direction)
    });
  };

  const addStep = (type: TemplateDrawCommandType = 'lineTo') => {
    onChange({
      ...document,
      steps: [...document.steps, createTemplateDrawStep(type)]
    });
  };

  return (
    <ListDesignPanel
      title="Draw steps"
      headerActions={(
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
        {document.steps.map((step, index) => (
          <TemplateStepRow
            key={step.id}
            step={step}
            index={index}
            rowCount={document.steps.length}
            inset={document.inset}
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
