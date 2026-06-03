import { useEffect, useId, useState, type ReactNode } from 'react';
import { Trash2Icon } from 'lucide-react';
import {
  formatSketchColorStorage,
  parseSketchColorFromChannels,
  parseSketchColorInput,
  sketchColorAlphaPercent,
  sketchColorChannelDrafts,
  sketchColorHex6,
  type ColorInputFormat,
  type ParsedColor,
  type SketchColorChannelDrafts
} from '@shared/sketch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText
} from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/** Room for swatch + format + 3 channel fields + opacity on one row. */
export const PALETTE_EDITOR_POPOVER_CLASS = 'w-[36rem] max-w-[calc(100vw-2rem)]';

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
    <Tooltip>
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
  endAddon,
  className
}: {
  channel: string;
  value: string;
  onChange: (value: string) => void;
  onCommit: () => void;
  max?: number;
  endAddon?: string;
  className?: string;
}) {
  const id = useId();

  return (
    <InputGroup className={cn('h-8 shrink-0', className)}>
      <InputGroupAddon align="inline-start" className="px-1.5">
        <HintTooltip label={CHANNEL_HINTS[channel] ?? channel}>
          <InputGroupText
            tabIndex={0}
            className="w-3 cursor-help font-mono text-xs lowercase text-muted-foreground"
          >
            {channel}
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
        className="w-full min-w-[2.75rem] font-mono text-xs tabular-nums"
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

export interface PaletteColorRowProps {
  color: string;
  index: number;
  onColorChange: (color: string) => void;
  onRemove: () => void;
  canRemove: boolean;
}

export function PaletteColorRow({
  color,
  index,
  onColorChange,
  onRemove,
  canRemove
}: PaletteColorRowProps) {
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
    const next = commitParsedColor(
      { ...parsed, a: clampOpacityPercent(alphaPercent) / 100 },
      onColorChange
    );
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
  const rgbChannelWidth = 'w-[4.75rem]';
  const hslChannelWidth = 'w-[5.5rem]';

  return (
    <div className="flex items-center gap-2" role="group" aria-label={rowLabel}>
      <Label htmlFor={swatchId} className="sr-only">
        {rowLabel} swatch
      </Label>
      <Input
        id={swatchId}
        type="color"
        aria-label={`${rowLabel} swatch`}
        className="h-8 w-10 shrink-0 cursor-pointer px-1"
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
            className="h-8 w-[4.25rem] shrink-0 text-xs"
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
          'flex min-w-0 items-center gap-1',
          format === 'hex' ? 'min-w-0 flex-1' : 'shrink-0'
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
          <InputGroup className="h-8 min-w-0 flex-1">
            <InputGroupAddon align="inline-start" className="px-2">
              <InputGroupText className="font-mono text-xs text-muted-foreground">#</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              id={hexId}
              aria-label={`${rowLabel} hex`}
              value={channels.hex}
              spellCheck={false}
              className="min-w-[6rem] font-mono text-xs uppercase tracking-wide"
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
                className={rgbChannelWidth}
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
                className={hslChannelWidth}
                onChange={(value) => updateChannel(channel, value)}
                onCommit={() => commitChannels()}
              />
            ))
          : null}
      </div>

      <HintTooltip label={OPACITY_HINT}>
        <div className="shrink-0">
          <Label htmlFor={opacityId} className="sr-only">
            {rowLabel} opacity
          </Label>
          <InputGroup className="h-8 w-[5.75rem]">
            <InputGroupInput
              id={opacityId}
              type="number"
              min={0}
              max={100}
              step={1}
              aria-label={`${rowLabel} opacity`}
              className="min-w-[2.75rem] text-right font-mono text-xs tabular-nums"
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
              <InputGroupText
                tabIndex={0}
                className="cursor-help text-xs text-muted-foreground"
              >
                %
              </InputGroupText>
            </InputGroupAddon>
          </InputGroup>
        </div>
      </HintTooltip>

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="shrink-0"
        aria-label={`Remove ${rowLabel}`}
        disabled={!canRemove}
        onClick={onRemove}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
}
