import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { clearBackground } from '../clear-background';

export function BackgroundCutout({ uri, apply }: { uri: string; apply: (uri: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const original = useRef<ImageData | null>(null);
  const sliderId = useId();
  const [open, setOpen] = useState(false);
  const [seed, setSeed] = useState<number | null>(null);
  const [tolerance, setTolerance] = useState(32);
  const [error, setError] = useState('');
  function preview(point: number, limit: number) {
    const source = original.current;
    const ctx = canvas.current?.getContext('2d');
    if (!source || !ctx) return;
    setSeed(point);
    try {
      const pixels = clearBackground(source.data, source.width, point, limit);
      ctx.putImageData(new ImageData(pixels, source.width), 0, 0);
      setError('');
    } catch (e) {
      ctx.putImageData(source, 0, 0);
      setError(e instanceof Error ? e.message : 'Could not preview cutout.');
    }
  }
  if (!open)
    return (
      <Button type="button" variant="outline" className="min-h-11" onClick={() => setOpen(true)}>
        Remove plain background
      </Button>
    );
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-sm">
        Tap a background color to clear the connected area. Tap again to try a different color.
      </p>
      <img
        hidden
        src={uri}
        alt=""
        onError={() => setError('Unable to load this photo.')}
        onLoad={({ currentTarget: img }) => {
          const c = canvas.current;
          if (!c) return;
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          if (!ctx) {
            setError('Preview unavailable.');
            return;
          }
          ctx.drawImage(img, 0, 0);
          original.current = ctx.getImageData(0, 0, c.width, c.height);
        }}
      />
      <button
        type="button"
        className="self-center max-w-full cursor-crosshair"
        aria-label="Sample background color (keyboard selects top left)"
        onClick={(e) => {
          const c = canvas.current;
          if (!c) return;
          const box = c.getBoundingClientRect();
          const x = e.detail
            ? Math.min(c.width - 1, Math.max(0, Math.floor(((e.clientX - box.left) * c.width) / box.width)))
            : 0;
          const y = e.detail
            ? Math.min(c.height - 1, Math.max(0, Math.floor(((e.clientY - box.top) * c.height) / box.height)))
            : 0;
          preview(y * c.width + x, tolerance);
        }}
      >
        <canvas
          ref={canvas}
          className="block max-h-[34dvh] max-w-full rounded-lg bg-muted"
          style={{
            backgroundImage: 'repeating-conic-gradient(var(--border) 0 25%, transparent 0 50%)',
            backgroundSize: '16px 16px'
          }}
        />
      </button>
      <label htmlFor={sliderId} className="text-sm">
        Color tolerance · {tolerance}
        <Slider
          id={sliderId}
          className="block h-11 w-full"
          min={0}
          max={128}
          value={tolerance}
          onChange={(e) => {
            const value = e.target.valueAsNumber;
            setTolerance(value);
            if (seed !== null) preview(seed, value);
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setOpen(false);
            setSeed(null);
            original.current = null;
            setError('');
          }}
        >
          Cancel
        </Button>
        <Button
          type="button"
          className="min-h-11 flex-1"
          disabled={seed === null || !!error}
          onClick={() => {
            const png = canvas.current?.toDataURL('image/png');
            if (!png?.startsWith('data:image/png;base64,') || png.length > 500000) {
              setError('Cutout too large. Try a smaller photo.');
              return;
            }
            apply(png);
          }}
        >
          Use cutout
        </Button>
      </div>
    </div>
  );
}
