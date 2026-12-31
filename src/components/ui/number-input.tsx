import { type ComponentProps, createContext, useContext, useEffect, useId, useState } from 'react';
import { cn } from '@/lib/utils';
import { Input } from './input';

export const NumericForm = createContext<((delta: number) => void) | undefined>(undefined);

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  value: number | string;
  onValueChange: (value: number) => void;
  integer?: boolean;
  count?: boolean;
};

export function numberInputError(
  text: string,
  { integer, count, min, max }: Pick<Props, 'integer' | 'count' | 'min' | 'max'>,
  changed = true
) {
  const n = Number(text);
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(n))
    return 'Enter a number.';
  if ((integer || count) && !Number.isInteger(n)) return 'Enter a whole number.';
  if (min != null && n < Number(min)) return `Minimum ${min}.`;
  if (count && changed && n > 3000) return 'Maximum 3,000.';
  if (max != null && n > Number(max)) return `Maximum ${max}.`;
}

export function NumberInput({
  value,
  onValueChange,
  integer,
  count,
  min,
  max,
  className,
  onBlur,
  onFocus,
  ...props
}: Props) {
  const messageId = useId();
  const updateErrors = useContext(NumericForm);
  const [draft, setDraft] = useState<{ text: string; value: number | string }>();
  const [focused, setFocused] = useState(false);
  // Drop a stale draft when the committed value changes from outside (slider, undo).
  // Keep the draft while it still matches so in-progress text such as "0.30" is preserved.
  if (draft && draft.value !== value) setDraft(undefined);
  const editing = draft !== undefined && (focused || draft.value === value);
  const raw = editing ? draft.text : String(value);
  const constraints = { integer, count, min, max };
  const problem = numberInputError(raw, constraints, editing);
  useEffect(() => {
    if (!problem || !updateErrors) return;
    updateErrors(1);
    return () => updateErrors(-1);
  }, [problem, updateErrors]);
  const warning = count && Number(raw) > 1000 ? 'Over 1,000 items may slow the preview.' : undefined;
  return (
    <div className="relative min-w-0 flex-1">
      <Input
        {...props}
        data-number-input=""
        type="text"
        inputMode="decimal"
        className={cn(className, 'touch-ui:min-h-11 touch-ui:min-w-11 touch-ui:text-base')}
        value={raw}
        aria-invalid={problem ? true : props['aria-invalid']}
        aria-describedby={problem || warning ? messageId : props['aria-describedby']}
        ref={(node) => {
          node?.setCustomValidity(problem ?? '');
          if (typeof props.ref === 'function') props.ref(node);
          else if (props.ref) props.ref.current = node;
        }}
        onChange={(event) => {
          const text = event.currentTarget.value;
          const invalid = numberInputError(text, constraints);
          const next = Number(text);
          setDraft({ text, value: invalid ? value : next });
          if (!invalid) onValueChange(next);
        }}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          if (!problem) setDraft(undefined);
          onBlur?.(event);
        }}
      />
      {problem || warning ? (
        <span
          data-number-message=""
          id={messageId}
          role={problem ? 'alert' : 'status'}
          className={cn(
            'block whitespace-normal text-xs',
            problem ? 'text-destructive' : 'text-muted-foreground'
          )}
        >
          {problem ?? warning}
        </span>
      ) : null}
    </div>
  );
}
