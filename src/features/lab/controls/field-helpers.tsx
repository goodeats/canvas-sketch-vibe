import type { LabIssue } from '@shared/rolls/lab';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { type ChangeEvent, type FocusEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ControlHelp } from '@/components/ui/control-help';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  addSwatchHidden,
  canRemoveSwatch,
  canToggleSwatchHidden,
  normalizeSwatchHidden,
  removeSwatchHidden,
  toggleSwatchHidden
} from '../lab-swatches';
import { designLabel, readable } from './design-labels';
import { numberDraftCommit } from './number-draft';

export const controlClass =
  'h-11 min-h-11 w-full min-w-0 rounded-lg border border-hairline bg-surface-raised px-2.5 text-base text-foreground outline-none transition-colors hover:border-hairline-strong focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

export const FILL_BASES = [
  'none',
  'defined',
  'random',
  'palette-selected',
  'palette-random',
  'palette-loop',
  'palette-loop-reverse',
  'range',
  'match-stroke',
  'pixel'
] as const;

export const STROKE_BASES = [
  'none',
  'defined',
  'random',
  'palette-selected',
  'palette-random',
  'palette-loop',
  'palette-loop-reverse',
  'range',
  'pixel'
] as const;

export function useRowKeys(count: number): string[] {
  const keys = useRef<string[]>([]);
  if (keys.current.length < count) {
    keys.current = [
      ...keys.current,
      ...Array.from({ length: count - keys.current.length }, () => crypto.randomUUID())
    ];
  } else if (keys.current.length > count) {
    keys.current = keys.current.slice(0, count);
  }
  return keys.current;
}

export function messagesFor(issues: LabIssue[], path: string, includeChildren = false): string[] {
  return issues
    .filter((issue) => issue.path === path || (includeChildren && issue.path.startsWith(`${path}.`)))
    .map((issue) => issue.message);
}

export function Field({
  label,
  path,
  issues,
  includeChildren = false,
  help,
  hideMessages = false,
  children
}: {
  label: string;
  path: string;
  issues: LabIssue[];
  includeChildren?: boolean;
  help?: { text: string; label: string };
  hideMessages?: boolean;
  children: (id: string, invalid: boolean) => ReactNode;
}) {
  const id = useId();
  const messages = hideMessages ? [] : messagesFor(issues, path, includeChildren);
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-lab-path={path}>
      {help ? (
        <div className="flex min-w-0 items-center gap-1">
          <Label htmlFor={id}>{label}</Label>
          <ControlHelp text={help.text} label={help.label} className="-my-2.5 min-h-8 min-w-8" />
        </div>
      ) : (
        <Label htmlFor={id}>{label}</Label>
      )}
      {children(id, messages.length > 0)}
      {messages.map((message) => (
        <p key={message} role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ))}
    </div>
  );
}

/**
 * Keep a local string draft while a numeric input is focused so intermediate
 * states like `""`, `"-"`, `"0."`, and `".3"` survive re-renders. The draft
 * resyncs to the external value when it changes from undo, redo, or a preset.
 */
export function useNumberDraft(
  value: number | string,
  onChange: (value: number | string) => void,
  options: { emptyValue?: number | string } = {}
) {
  const [draft, setDraft] = useState(() => String(value));
  const [focused, setFocused] = useState(false);
  const lastEmitted = useRef<number | string>(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const emptyValueRef = useRef(options.emptyValue);
  emptyValueRef.current = options.emptyValue;

  useEffect(() => {
    if (Object.is(value, lastEmitted.current)) return;
    lastEmitted.current = value;
    setDraft(String(value));
  }, [value]);

  const commit = (raw: string, final: boolean) => {
    const next = numberDraftCommit(raw, final);
    if (!next.emit) return;
    const emitted =
      next.value === '' && emptyValueRef.current !== undefined ? emptyValueRef.current : next.value;
    if (Object.is(emitted, lastEmitted.current)) return;
    lastEmitted.current = emitted;
    onChangeRef.current(emitted);
  };

  return {
    focused,
    inputProps: {
      value: focused ? draft : String(value),
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const raw = event.target.value;
        setDraft(raw);
        commit(raw, false);
      },
      onFocus: () => {
        setFocused(true);
        setDraft(String(value));
      },
      onBlur: (event: FocusEvent<HTMLInputElement>) => {
        const raw = event.currentTarget.value;
        setDraft(raw);
        commit(raw, true);
        setFocused(false);
      }
    }
  };
}

export function NumberField({
  label,
  path,
  value,
  issues,
  onChange
}: {
  label: string;
  path: string;
  value: number | string;
  issues: LabIssue[];
  onChange: (value: number | string) => void;
}) {
  const { focused, inputProps } = useNumberDraft(value, onChange);
  return (
    <Field label={label} path={path} issues={issues} hideMessages={focused}>
      {(id, invalid) => (
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={invalid || undefined}
          className="min-h-11 text-base"
          {...inputProps}
        />
      )}
    </Field>
  );
}

export function SelectField({
  label,
  path,
  value,
  options,
  description,
  help,
  issues,
  onChange
}: {
  label: string;
  path: string;
  value: string;
  options: { value: string; label: string }[];
  description?: string;
  help?: { text: string; label: string };
  issues: LabIssue[];
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label} path={path} issues={issues} help={help}>
      {(id, invalid) => (
        <>
          <select
            id={id}
            className={controlClass}
            value={value}
            aria-describedby={description ? `${id}-description` : undefined}
            aria-invalid={invalid || undefined}
            onChange={(event) => onChange(event.target.value)}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label === option.value ? readable(option.value) : option.label}
              </option>
            ))}
          </select>
          {description ? (
            <p id={`${id}-description`} className="text-muted-foreground text-xs">
              {description}
            </p>
          ) : null}
        </>
      )}
    </Field>
  );
}

export function ColorField({
  label,
  path,
  value,
  issues,
  onChange
}: {
  label: string;
  path: string;
  value: string;
  issues: LabIssue[];
  onChange: (value: string) => void;
}) {
  const swatch = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000';
  return (
    <Field label={label} path={path} issues={issues}>
      {(id, invalid) => (
        <div className="flex min-w-0 gap-2">
          <input
            type="color"
            aria-label={`${label} swatch`}
            className="size-11 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1"
            value={swatch}
            onChange={(event) => onChange(event.target.value)}
          />
          <Input
            id={id}
            autoComplete="off"
            aria-invalid={invalid || undefined}
            className="min-h-11 font-mono text-base"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      )}
    </Field>
  );
}

export function Swatches({
  label,
  path,
  colors,
  issues,
  addLabel,
  hidden,
  onChange,
  onHiddenChange
}: {
  label: string;
  path: string;
  colors: string[];
  issues: LabIssue[];
  addLabel: string;
  hidden?: boolean[];
  onChange: (colors: string[]) => void;
  onHiddenChange?: (hidden: boolean[]) => void;
}) {
  const keys = useRowKeys(colors.length);
  const [localHidden, setLocalHidden] = useState<boolean[]>([]);
  const flags = normalizeSwatchHidden(hidden ?? localHidden, colors.length);

  function changeHidden(next: boolean[]) {
    if (hidden === undefined) setLocalHidden(next);
    onHiddenChange?.(next);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" data-lab-path={path}>
      <span className="font-medium text-sm">{label}</span>
      <ul className="flex flex-col gap-2">
        {colors.map((color, index) => {
          const muted = flags[index] === true;
          return (
            <li
              key={keys[index]}
              className={cn(
                'flex min-w-0 items-end gap-2 [&>div]:min-w-0 [&>div]:flex-1',
                muted && 'opacity-60'
              )}
              data-swatch-hidden={muted ? 'true' : undefined}
            >
              <ColorField
                label={`${label} ${index + 1}`}
                path={`${path}.${index}`}
                value={color}
                issues={issues}
                onChange={(next) =>
                  onChange(colors.map((item, itemIndex) => (itemIndex === index ? next : item)))
                }
              />
              <IconButton
                type="button"
                variant="ghost"
                className="size-11 shrink-0"
                aria-pressed={!muted}
                label={muted ? `Show ${label} ${index + 1}` : `Hide ${label} ${index + 1}`}
                disabled={!canToggleSwatchHidden(flags, index)}
                onClick={() => changeHidden(toggleSwatchHidden(flags, index))}
              >
                {muted ? <EyeOff /> : <Eye />}
              </IconButton>
              <IconButton
                type="button"
                variant="outline"
                className="size-11 shrink-0"
                label={`Remove ${label} ${index + 1}`}
                disabled={!canRemoveSwatch(flags, index)}
                onClick={() => {
                  onChange(colors.filter((_, itemIndex) => itemIndex !== index));
                  changeHidden(removeSwatchHidden(flags, index));
                }}
              >
                <Trash2 />
              </IconButton>
            </li>
          );
        })}
      </ul>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() => {
          onChange([...colors, colors[colors.length - 1] ?? '#888888']);
          changeHidden(addSwatchHidden(flags));
        }}
      >
        <Plus />
        {addLabel}
      </Button>
    </div>
  );
}

export function basisOptions(bases: readonly string[], current: string) {
  const values = bases.includes(current) ? bases : [...bases, current];
  return values.map((value) => ({ value, label: designLabel(value) }));
}

export function PaletteHint({ prefix }: { prefix: string }) {
  return (
    <Button
      type="button"
      variant="link"
      className="min-h-11 justify-start px-0 text-muted-foreground text-xs"
      onClick={() => {
        const section = document.querySelector<HTMLDetailsElement>(
          `details[data-lab-path="${prefix}.sections.palette"]`
        );
        if (section) {
          section.open = true;
          section.querySelector('summary')?.focus();
          section.scrollIntoView({ block: 'start' });
        }
      }}
    >
      Uses this layer’s Palette
    </Button>
  );
}
