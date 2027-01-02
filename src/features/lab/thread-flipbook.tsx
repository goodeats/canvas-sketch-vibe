import { pingPongOrder } from '@canvas-sketch-vibe/triangle-core';
import type { LabThreadFrame } from '@shared/rolls/lab';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Slider } from '@/components/ui/slider';
import { RollViewerButton } from '@/features/rolls/components/roll-viewer';
import { OnionSkin } from './onion-skin';
import {
  defaultFlipbookFps,
  FLIPBOOK_FPS_OPTIONS,
  type FlipbookFps,
  flipbookEscapeBlockedByNestedOverlay
} from './thread-flipbook-defaults';
import {
  advanceFlipbookPlayback,
  flipbookFrameIntervalMs,
  frameImageSrc,
  frameNeighbours
} from './thread-frames';

/**
 * Loops the stored PNGs on a roll lineage in thread order. It only reads the
 * roll endpoints: playback never re-rolls, re-renders, or writes a roll.
 */
export function ThreadFlipbook({
  frames,
  title,
  onClose,
  onExpand,
  onFrameChange,
  autoPlay = true,
  continuousMotion = false,
  onionSkin = false,
  onionSkinToggle,
  imageSrc = frameImageSrc
}: {
  frames: LabThreadFrame[];
  title: string;
  onClose: () => void;
  onExpand?: (id: string) => void;
  /** Reports the on-screen frame for still Export (PAT-510 part 1). */
  onFrameChange?: (frame: LabThreadFrame, index: number) => void;
  autoPlay?: boolean;
  /** When true, start at the continuous-motion default fps (PAT-511 / PAT-506). */
  continuousMotion?: boolean;
  onionSkin?: boolean;
  onionSkinToggle?: ReactNode;
  /** Tests can swap in a data URI; the real app reads the stored roll PNG. */
  imageSrc?: (frame: LabThreadFrame) => string;
}) {
  const count = frames.length;
  const canPlay = count > 1;
  const sliderId = useId();
  const heading = `${title} flipbook`;
  const [index, setIndex] = useState(0);
  // Start paused on SSR/first paint so Pause is not clickable until hydration
  // attaches React handlers (Playwright was clicking inert SSR markup).
  const [playing, setPlaying] = useState(false);
  // Session-local speed: user changes stick until the player unmounts (PAT-511).
  const [fps, setFps] = useState<FlipbookFps>(() => defaultFlipbookFps(continuousMotion));
  const [loop, setLoop] = useState(true);
  const [pingPong, setPingPong] = useState(false);
  // Playback cursor into `order`; only meaningful while ping-pong is on.
  const [position, setPosition] = useState(0);
  const order = useMemo(() => (pingPong ? pingPongOrder(count) : null), [pingPong, count]);

  const currentIndex = Math.min(index, count - 1);
  const frame = frames[currentIndex];

  // Manual Previous/Next, the scrubber, and Play-after-end work on the real
  // frame index. Resume playback from the first order position for that frame.
  function showFrame(nextIndex: number) {
    setIndex(nextIndex);
    if (!order) return;
    const nextPosition = order.indexOf(nextIndex);
    setPosition(Math.max(nextPosition, 0));
  }

  useEffect(() => {
    if (!frame || !onFrameChange) return;
    onFrameChange(frame, currentIndex);
  }, [currentIndex, frame, onFrameChange]);

  useEffect(() => {
    if (autoPlay && canPlay) setPlaying(true);
  }, [autoPlay, canPlay]);

  useEffect(() => {
    for (const item of frames) {
      const image = new Image();
      image.src = imageSrc(item);
    }
  }, [frames, imageSrc]);

  useEffect(() => {
    if (index < count) return;
    const lastIndex = Math.max(0, count - 1);
    setIndex(lastIndex);
    if (order) setPosition(Math.max(0, order.indexOf(lastIndex)));
  }, [count, index, order]);

  useEffect(() => {
    if (!playing || !canPlay || !frame) return;
    const timer = window.setTimeout(() => {
      const next = advanceFlipbookPlayback({ index, position, playing: true }, { count, loop, order });
      setIndex(next.index);
      setPosition(next.position);
      setPlaying(next.playing);
    }, flipbookFrameIntervalMs(fps));
    return () => window.clearTimeout(timer);
  }, [canPlay, count, fps, frame, index, loop, order, playing, position]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (flipbookEscapeBlockedByNestedOverlay()) return;
      event.preventDefault();
      onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const controls = (
    <div
      data-thread-controls
      className="flex w-full shrink-0 flex-col gap-3 border-t bg-background/95 px-3 py-3 backdrop-blur lg:max-w-sm lg:border-t-0 lg:border-l lg:px-4"
    >
      <div className="flex items-center gap-2">
        <IconButton
          type="button"
          variant="outline"
          className="shrink-0"
          tooltipSide="top"
          label="Previous frame"
          disabled={!canPlay}
          onClick={() => {
            setPlaying(false);
            showFrame((currentIndex - 1 + count) % count);
          }}
        >
          <ChevronLeft />
          <span className="sm:hidden">Previous</span>
        </IconButton>
        <Button
          type="button"
          className="min-h-11 min-w-24 flex-1"
          aria-label={playing ? 'Pause' : 'Play'}
          disabled={!canPlay}
          onClick={() => {
            // With loop off, Play after the last frame starts the thread again.
            if (!playing && !loop) {
              if (order) {
                if (position >= order.length - 1) {
                  setPosition(0);
                  setIndex(order[0] ?? 0);
                }
              } else if (currentIndex >= count - 1) {
                setIndex(0);
              }
            }
            setPlaying((value) => !value);
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? 'Pause' : 'Play'}
        </Button>
        <IconButton
          type="button"
          variant="outline"
          className="shrink-0"
          tooltipSide="top"
          label="Next frame"
          disabled={!canPlay}
          onClick={() => {
            setPlaying(false);
            showFrame((currentIndex + 1) % count);
          }}
        >
          <ChevronRight />
          <span className="sm:hidden">Next</span>
        </IconButton>
      </div>
      <label htmlFor={sliderId} className="flex min-h-11 min-w-0 items-center gap-3 text-sm">
        <span className="sr-only">Frame</span>
        <Slider
          id={sliderId}
          min={0}
          max={Math.max(0, count - 1)}
          step={1}
          value={frame ? currentIndex : 0}
          disabled={!canPlay}
          aria-label="Frame"
          aria-valuetext={
            frame ? `Frame ${currentIndex + 1} of ${count}, seed ${frame.seed}` : `Frame 0 of ${count}`
          }
          className="flex-1 accent-foreground"
          onChange={(event) => {
            setPlaying(false);
            showFrame(event.target.valueAsNumber);
          }}
        />
      </label>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <span>FPS</span>
          <select
            className="h-11 rounded-lg border border-input bg-background px-2.5 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 dark:bg-input/30"
            value={fps}
            disabled={!canPlay}
            aria-label="Frames per second"
            onChange={(event) => setFps(Number(event.target.value) as FlipbookFps)}
          >
            {FLIPBOOK_FPS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 rounded border border-input"
            checked={loop}
            disabled={!canPlay}
            onChange={(event) => setLoop(event.target.checked)}
          />
          Loop
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 rounded border border-input"
            checked={pingPong}
            disabled={count <= 2}
            onChange={(event) => {
              const checked = event.target.checked;
              setPingPong(checked);
              if (checked) {
                const nextOrder = pingPongOrder(count);
                const nextPosition = nextOrder.indexOf(currentIndex);
                setPosition(Math.max(nextPosition, 0));
              }
            }}
          />
          Ping-pong
        </label>
        {canPlay ? onionSkinToggle : null}
        {frame ? (
          <p
            data-frame-counter
            className="text-muted-foreground min-w-0 font-mono text-xs break-all tabular-nums"
          >
            {currentIndex + 1} / {count} · {frame.seed}
          </p>
        ) : null}
      </div>
      {!canPlay ? (
        <p className="text-muted-foreground text-sm">
          This roll starts a thread. Re-roll it to add a second frame before playing.
        </p>
      ) : null}
    </div>
  );

  if (!frame) {
    return (
      <main data-thread-flipbook className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 px-4 pt-4 md:px-6">
          <h1 className="font-semibold text-lg tracking-tight">{heading}</h1>
          <Button type="button" variant="ghost" className="min-h-11" onClick={onClose}>
            <X />
            Back to preview
          </Button>
        </div>
        <p className="text-muted-foreground p-4 text-sm">This thread has no stored stills to play.</p>
        {controls}
      </main>
    );
  }

  return (
    <main data-thread-flipbook className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-4 md:px-6">
        <h1 className="min-w-0 truncate font-semibold text-lg tracking-tight">{heading}</h1>
        <Button type="button" variant="ghost" className="min-h-11 shrink-0" onClick={onClose}>
          <X />
          Back to preview
        </Button>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden p-4 md:p-6">
          <div className="relative max-w-full">
            {onExpand ? (
              <RollViewerButton
                roll={frame}
                className="absolute right-2 bottom-2 z-10 bg-background/90"
                onOpen={(id) => {
                  setPlaying(false);
                  onExpand(id);
                }}
              />
            ) : null}
            <img
              data-thread-frame
              data-frame-id={frame.id}
              data-frame-index={currentIndex}
              alt={`${title}, seed ${frame.seed}, frame ${currentIndex + 1} of ${count}`}
              src={imageSrc(frame)}
              width={frame.canvasWidth}
              height={frame.canvasHeight}
              className="h-auto max-h-[calc(100svh-var(--app-topbar)-var(--app-tabbar)-16rem)] w-auto max-w-full object-contain lg:max-h-[calc(100svh-var(--app-topbar)-8rem)]"
              style={{ aspectRatio: `${frame.canvasWidth} / ${frame.canvasHeight}` }}
            />
            {onionSkin && canPlay ? (
              <OnionSkin neighbours={frameNeighbours(frames, currentIndex)} imageSrc={imageSrc} />
            ) : null}
          </div>
        </div>
        {controls}
      </div>
    </main>
  );
}
