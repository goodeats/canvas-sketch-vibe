import {
  type ColorInputFormat,
  formatSketchColorStorage,
  type PaletteColor,
  type ParsedColor,
  parseSketchColorFromChannels,
  parseSketchColorInput,
  type SketchColorChannelDrafts,
  sketchColorAlphaPercent,
  sketchColorChannelDrafts,
  sketchColorHex6
} from '@shared/sketch';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  EyeIcon,
  EyeOffIcon,
  GripVerticalIcon,
  Trash2Icon
} from 'lucide-react';
import { type DragEvent, type ReactNode, useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import {
  inspectorRowActionClass,
  inspectorRowCompactActionClass,
  inspectorRowReorderClass
} from '../inspector-row-surface';

export const PALETTE_EDITOR_POPOVER_CLASS = 'w-[32rem] max-w-[calc(100vw-2rem)] p-2 gap-2';

export const PALETTE_TOOLTIP_DELAY_MS = 1000;

/** Columns: grip | reorder | swatch | format | values | opacity | eye | trash */
export const PALETTE_COLOR_ROW_GRID_CLASS =
  'grid w-full touch-ui:flex touch-ui:flex-wrap touch-ui:gap-y-1 grid-cols-[1rem_1rem_2.5rem_4.25rem_minmax(0,1fr)_5.25rem_1.5rem_1.5rem] items-center gap-x-1';

const FORMAT_OPTIONS: { value: ColorInputFormat; label: string; hint: string }[] = [
  { value: 'hex', label: 'Hex', hint: 'Edit as a 6-digit hex code (#RRGGBB).' },
  { value: 'rgb', label: 'RGB', hint: 'Edit red, green, and blue channels (0–255).' },
  { value: 'hsl', label: 'HSL', hint: 'Edit hue (0–360°), saturation, and lightness (0–100%).' }
];

const RGB_CHANNELS = ['r', 'g', 'b'] as const;
const HSL_CHANNELS = ['h', 's', 'l'] as const;

const CHANNEL_HINTS: Record<string, string> = {
  r: 'Red channel, 0–255.',
  g: 'Green channel, 0–255.',
  b: 'Blue channel, 0–255.',
  h: 'Hue in degrees, 0–360.',
  s: 'Saturation, 0–100%.',
  l: 'Lightness, 0–100%.'
};

const OPACITY_HINT =
  'How opaque this palette color is when used for fill or stroke (0–100%). Separate from layer/triangle opacity sliders.';

const VISIBILITY_HINT = 'Include this color when the sketch samples the palette (loop, random, etc.).';

function commitParsedColor(parsed: ParsedColor, onColorChange: (color: string) => void): string {
  const next = formatSketchColorStorage(parsed);
  onColorChange(next);
  return next;
}

function clampOpacityPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 100;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

function HintTooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip delayDuration={PALETTE_TOOLTIP_DELAY_MS}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" sideOffset={6} className="max-w-[14rem] text-center">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function ChannelInputGroup({
  channel,
  value,
  onChange,
  onCommit,
  max,
  endAddon
}: {
  channel: string;
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  max?: number;
  endAddon?: string;
}) {
  const id = useId();

  return (
    <InputGroup className="h-8 min-w-0 w-full">
      <InputGroupAddon align="inline-start" className="px-1.5">
        <HintTooltip label={CHANNEL_HINTS[channel] ?? channel}>
          <InputGroupText
            tabIndex={0}
            className="w-3 cursor-help font-mono text-xs lowercase text-muted-foreground"
          >
            <Label htmlFor={id} className="text-xs">
              {channel}
            </Label>
          </InputGroupText>
        </HintTooltip>
      </InputGroupAddon>
      <InputGroupInput
        id={id}
        type="number"
        min={0}
        max={max}
        step={1}
        value={value}
        className="min-w-0 font-mono text-xs tabular-nums"
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          }
        }}
      />
      {endAddon ? (
        <InputGroupAddon align="inline-end" className="px-1.5">
          <InputGroupText className="text-xs text-muted-foreground">{endAddon}</InputGroupText>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );
}

function ReorderButtons({
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown
}: {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  return (
    <div className={inspectorRowReorderClass}>
      <Button
        type="button"
        variant="ghost"
        size="icon-compact"
        className={inspectorRowCompactActionClass}
        aria-label="Move color up"
        disabled={!canMoveUp}
        onClick={onMoveUp}
      >
        <ChevronUpIcon className="size-2.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-compact"
        className={inspectorRowCompactActionClass}
        aria-label="Move color down"
        disabled={!canMoveDown}
        onClick={onMoveDown}
      >
        <ChevronDownIcon className="size-2.5" />
      </Button>
    </div>
  );
}

export interface PaletteColorRowProps {
  entry: PaletteColor;
  index: number;
  canRemove: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onDragOver?: () => void;
  onDrop?: () => void;
  onColorChange: (color: string) => void;
  onVisibleChange: (visible: boolean) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}

export function PaletteColorRow({
  entry,
  index,
  canRemove,
  canMoveUp,
  canMoveDown,
  isDragging = false,
  isDropTarget = false,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onColorChange,
  onVisibleChange,
  onMoveUp,
  onMoveDown,
  onRemove
}: PaletteColorRowProps) {
  const color = entry.color;
  const rowId = useId();
  const swatchId = `${rowId}-swatch`;
  const hexId = `${rowId}-hex`;
  const opacityId = `${rowId}-opacity`;
  const [format, setFormat] = useState<ColorInputFormat>('hex');
  const [channels, setChannels] = useState<SketchColorChannelDrafts>(() => sketchColorChannelDrafts(color));
  const [opacityDraft, setOpacityDraft] = useState(() => String(sketchColorAlphaPercent(color)));
  const [channelsFocused, setChannelsFocused] = useState(false);
  const [opacityFocused, setOpacityFocused] = useState(false);

  const formatHint = FORMAT_OPTIONS.find((option) => option.value === format)?.hint ?? '';

  useEffect(() => {
    if (!channelsFocused) {
      setChannels(sketchColorChannelDrafts(color));
    }
    if (!opacityFocused) {
      setOpacityDraft(String(sketchColorAlphaPercent(color)));
    }
  }, [color, channelsFocused, opacityFocused]);

  const commitChannels = (drafts = channels, alphaPercent = Number(opacityDraft)) => {
    const parsed = parseSketchColorFromChannels(format, drafts);
    if (!parsed) {
      setChannels(sketchColorChannelDrafts(color));
      return;
    }
    const next = commitParsedColor({ ...parsed, a: clampOpacityPercent(alphaPercent) / 100 }, onColorChange);
    setChannels(sketchColorChannelDrafts(next));
    setOpacityDraft(String(sketchColorAlphaPercent(next)));
  };

  const commitOpacity = (raw: string) => {
    const percent = clampOpacityPercent(Number(raw));
    const parsed = parseSketchColorFromChannels(format, channels) ?? parseSketchColorInput(color, 'hex');
    if (!parsed) {
      setOpacityDraft(String(sketchColorAlphaPercent(color)));
      return;
    }
    const next = commitParsedColor({ ...parsed, a: percent / 100 }, onColorChange);
    setOpacityDraft(String(sketchColorAlphaPercent(next)));
    if (!channelsFocused) {
      setChannels(sketchColorChannelDrafts(next));
    }
  };

  const handleFormatChange = (nextFormat: ColorInputFormat) => {
    setChannels(sketchColorChannelDrafts(color));
    setFormat(nextFormat);
  };

  const updateChannel = (key: keyof SketchColorChannelDrafts, value: string) => {
    setChannels((current) => ({ ...current, [key]: value }));
  };

  const rowLabel = `Palette color ${index + 1}`;

  const handleDragStart = (event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', entry.id);
    onDragStart?.();
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    onDragOver?.();
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    onDrop?.();
  };

  return (
    <div
      className={cn(
        PALETTE_COLOR_ROW_GRID_CLASS,
        entry.visible === false && 'opacity-45',
        isDragging && 'opacity-40',
        isDropTarget && 'rounded-md ring-1 ring-border'
      )}
      role="group"
      aria-label={rowLabel}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-compact"
        draggable
        className={cn(inspectorRowCompactActionClass, 'cursor-grab rounded-sm active:cursor-grabbing')}
        aria-label={`Drag to reorder ${rowLabel}`}
        title="Drag to reorder"
        onDragStart={handleDragStart}
        onDragEnd={() => onDragEnd?.()}
      >
        <GripVerticalIcon className="size-2.5" />
      </Button>

      <ReorderButtons
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
      />

      <Label htmlFor={swatchId} className="sr-only">
        {rowLabel} swatch
      </Label>
      <Input
        id={swatchId}
        type="color"
        aria-label={`${rowLabel} swatch`}
        className="h-8 w-10 cursor-pointer px-1"
        value={sketchColorHex6(color)}
        onChange={(event) => {
          const parsed = parseSketchColorInput(event.target.value, 'hex');
          if (!parsed) {
            return;
          }
          const next = commitParsedColor(
            { ...parsed, a: sketchColorAlphaPercent(color) / 100 },
            onColorChange
          );
          setChannels(sketchColorChannelDrafts(next));
        }}
      />

      <Select value={format} onValueChange={(value) => handleFormatChange(value as ColorInputFormat)}>
        <HintTooltip label={formatHint}>
          <SelectTrigger
            aria-label={`${rowLabel} format`}
            size="sm"
            className="h-8 w-full touch-ui:w-auto text-xs"
          >
            <SelectValue />
          </SelectTrigger>
        </HintTooltip>
        <SelectContent align="start">
          {FORMAT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div
        className={cn(
          'min-w-0 touch-ui:w-full touch-ui:basis-full',
          format === 'hex' ? 'grid grid-cols-1' : 'grid grid-cols-3 gap-1'
        )}
        onFocusCapture={() => setChannelsFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setChannelsFocused(false);
            commitChannels();
          }
        }}
      >
        {format === 'hex' ? (
          <InputGroup className="h-8 min-w-0 w-full">
            <InputGroupAddon align="inline-start" className="px-2">
              <InputGroupText className="font-mono text-xs text-muted-foreground">#</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              id={hexId}
              aria-label={`${rowLabel} hex`}
              value={channels.hex}
              spellCheck={false}
              className="min-w-0 font-mono text-xs touch-ui:text-base uppercase tracking-wide"
              onChange={(event) => updateChannel('hex', event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                  commitChannels({ ...channels, hex: event.currentTarget.value });
                }
              }}
            />
          </InputGroup>
        ) : null}

        {format === 'rgb'
          ? RGB_CHANNELS.map((channel) => (
              <ChannelInputGroup
                key={channel}
                channel={channel}
                value={channels[channel]}
                max={255}
                onChange={(value) => updateChannel(channel, value)}
                onCommit={() => commitChannels()}
              />
            ))
          : null}

        {format === 'hsl'
          ? HSL_CHANNELS.map((channel) => (
              <ChannelInputGroup
                key={channel}
                channel={channel}
                value={channels[channel]}
                max={channel === 'h' ? 360 : 100}
                endAddon={channel === 'h' ? undefined : '%'}
                onChange={(value) => updateChannel(channel, value)}
                onCommit={() => commitChannels()}
              />
            ))
          : null}
      </div>

      <HintTooltip label={OPACITY_HINT}>
        <div className="min-w-0 touch-ui:flex-1">
          <Label htmlFor={opacityId} className="text-xs text-muted-foreground">
            Opacity
          </Label>
          <InputGroup className="h-8 w-full">
            <InputGroupInput
              id={opacityId}
              type="number"
              min={0}
              max={100}
              step={1}
              aria-label={`${rowLabel} opacity`}
              className="min-w-0 text-right font-mono text-xs tabular-nums"
              value={opacityDraft}
              onFocus={() => setOpacityFocused(true)}
              onBlur={() => {
                setOpacityFocused(false);
                commitOpacity(opacityDraft);
              }}
              onChange={(event) => setOpacityDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                }
              }}
            />
            <InputGroupAddon align="inline-end" className="px-1.5">
              <InputGroupText tabIndex={0} className="cursor-help text-xs text-muted-foreground">
                %
              </InputGroupText>
            </InputGroupAddon>
          </InputGroup>
        </div>
      </HintTooltip>

      <HintTooltip label={VISIBILITY_HINT}>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={inspectorRowActionClass}
          aria-label={entry.visible ? `Hide ${rowLabel}` : `Show ${rowLabel}`}
          onClick={() => onVisibleChange(!entry.visible)}
        >
          {entry.visible ? <EyeIcon className="size-3.5" /> : <EyeOffIcon className="size-3.5" />}
        </Button>
      </HintTooltip>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={inspectorRowActionClass}
        aria-label={`Remove ${rowLabel}`}
        disabled={!canRemove}
        onClick={onRemove}
      >
        <Trash2Icon className="size-3.5" />
      </Button>
    </div>
  );
}
