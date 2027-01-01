import {
  formatSketchColorForInput,
  normalizeSketchColor,
  parseSketchColorInput,
  sketchColorToCss
} from '@shared/sketch';
import { SettingsIcon } from 'lucide-react';
import { type ComponentProps, type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NumberInput } from '@/components/ui/number-input';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  INSPECTOR_ROW_H,
  inspectorRowActionClass,
  inspectorRowControlClass,
  inspectorRowInputClass
} from '../inspector-row-surface';
import type { SidebarSelectOption, SidebarSelectOptionGroup } from './sidebar-select-field';

function isGrouped<T extends string>(
  options: SidebarSelectOption<T>[] | SidebarSelectOptionGroup<T>[]
): options is SidebarSelectOptionGroup<T>[] {
  return options.length > 0 && 'options' in options[0];
}

export interface DesignRowSelectProps<T extends string = string> {
  id: string;
  value: T;
  onValueChange: (value: T) => void;
  options: SidebarSelectOption<T>[] | SidebarSelectOptionGroup<T>[];
  placeholder?: string;
  className?: string;
}

export function DesignRowSelect<T extends string>({
  id,
  value,
  onValueChange,
  options,
  placeholder,
  className
}: DesignRowSelectProps<T>) {
  let selectContent: ReactNode;

  if (isGrouped(options)) {
    selectContent = options.map((group) => (
      <SelectGroup key={group.label}>
        <SelectLabel>{group.label}</SelectLabel>
        {group.options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectGroup>
    ));
  } else {
    selectContent = options.map((option) => (
      <SelectItem key={option.value} value={option.value}>
        {option.label}
      </SelectItem>
    ));
  }

  return (
    <Select value={value} onValueChange={(next) => onValueChange(next as T)}>
      <SelectTrigger id={id} size="sm" className={cn(inspectorRowControlClass, className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>{selectContent}</SelectContent>
    </Select>
  );
}

export interface DesignRowColorValueProps {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  showHex?: boolean;
}

export function DesignRowColorValue({ id, value, onValueChange, showHex = true }: DesignRowColorValueProps) {
  const [hexDraft, setHexDraft] = useState(() => formatSketchColorForInput(value, 'hex'));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setHexDraft(formatSketchColorForInput(value, 'hex'));
    }
  }, [value, focused]);

  const commitHex = (raw: string) => {
    const normalized = normalizeSketchColor(raw.startsWith('#') ? raw : `#${raw}`);
    if (normalized) {
      onValueChange(normalized);
      setHexDraft(formatSketchColorForInput(normalized, 'hex'));
      return;
    }
    setHexDraft(formatSketchColorForInput(value, 'hex'));
  };

  return (
    <div className={cn(INSPECTOR_ROW_H, 'flex min-w-0 flex-1 items-center gap-1.5 px-2')}>
      <label
        htmlFor={`${id}-swatch`}
        className="relative size-4 touch-ui:size-11 shrink-0 cursor-pointer overflow-hidden rounded-sm ring-1 ring-white/15"
      >
        <span aria-hidden className="absolute inset-0" style={{ backgroundColor: sketchColorToCss(value) }} />
        <input
          id={`${id}-swatch`}
          type="color"
          value={
            parseSketchColorInput(value, 'hex')
              ? `#${formatSketchColorForInput(value, 'hex').toLowerCase()}`
              : value
          }
          onChange={(event) => onValueChange(normalizeSketchColor(event.target.value) ?? event.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      {showHex ? (
        <input
          id={id}
          aria-label="Color hex value"
          className={cn(inspectorRowInputClass, 'min-w-0 flex-1 font-mono uppercase tracking-wide')}
          value={hexDraft}
          spellCheck={false}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            commitHex(hexDraft);
          }}
          onChange={(event) => setHexDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.currentTarget.blur();
            }
          }}
        />
      ) : null}
    </div>
  );
}

export interface DesignRowNumberValueProps {
  id: string;
  value: number;
  onValueChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
  className?: string;
  inputProps?: Omit<
    ComponentProps<typeof NumberInput>,
    'onValueChange' | 'value' | 'onChange' | 'id' | 'className'
  >;
}

export function DesignRowNumberValue({
  id,
  value,
  onValueChange,
  prefix,
  suffix,
  className,
  inputProps
}: DesignRowNumberValueProps) {
  return (
    <div
      className={cn(
        INSPECTOR_ROW_H,
        'flex min-w-0 flex-1 items-center gap-1 px-2',
        prefix &&
          'touch-ui:grid touch-ui:grid-cols-[minmax(0,1fr)_auto] touch-ui:gap-y-0 touch-ui:pt-1 touch-ui:[&>label]:col-span-2',
        className
      )}
    >
      {prefix ? (
        <Label htmlFor={id} className="shrink-0 text-xs text-muted-foreground">
          {prefix}
        </Label>
      ) : null}
      <NumberInput
        id={id}
        type="number"
        value={value}
        onValueChange={onValueChange}
        className={cn(
          inspectorRowInputClass,
          'h-6 min-w-[2ch] flex-1 rounded-none border-0 px-0 text-right tabular-nums'
        )}
        {...inputProps}
      />
      {suffix ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{suffix}</span> : null}
    </div>
  );
}

export interface DesignRowPopoverProps {
  title: string;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  headerActions?: ReactNode;
  /** When true, styles the trigger for inside the field pill. */
  inline?: boolean;
}

export function DesignRowPopover({
  title,
  children,
  className,
  bodyClassName,
  headerActions,
  inline = false
}: DesignRowPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={cn(
            inspectorRowActionClass,
            inline ? cn(INSPECTOR_ROW_H, 'w-7 rounded-none') : undefined
          )}
          aria-label={`${title} settings`}
          title={`${title} settings`}
        >
          <SettingsIcon className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className={className ?? 'w-60'}>
        <PopoverHeader
          className={headerActions ? 'flex flex-row items-center justify-between gap-2' : undefined}
        >
          <PopoverTitle>{title}</PopoverTitle>
          {headerActions}
        </PopoverHeader>
        <div className={cn('space-y-3', bodyClassName)}>{children}</div>
      </PopoverContent>
    </Popover>
  );
}
