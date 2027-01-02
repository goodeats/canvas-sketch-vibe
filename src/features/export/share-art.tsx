import { Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { downloadExportBlob, isAbortError } from './share-export';

type Artwork = { src: string; publicUrl?: string };

async function renderPng(src: string, framed: boolean) {
  const art = new Image();
  art.src = src;
  await art.decode();
  const longest = Math.max(art.naturalWidth, art.naturalHeight);
  const scale = src.startsWith('data:image/svg') ? 2048 / longest : framed ? Math.min(1, 2048 / longest) : 1;
  const width = Math.max(1, Math.round(art.naturalWidth * scale));
  const height = Math.max(1, Math.round(art.naturalHeight * scale));
  const margin = framed ? Math.max(8, Math.round(Math.min(width, height) * 0.05)) : 0;
  const canvas = document.createElement('canvas');
  canvas.width = width + 2 * margin;
  canvas.height = height + 3 * margin;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error();
  if (framed) {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'dimgray';
    ctx.font = `500 ${margin * 0.65}px system-ui`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('▲  traingles.com', width + margin, height + 2 * margin, width);
  }
  ctx.drawImage(art, margin, margin, width, height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject()))
  );
  return new File([blob], framed ? 'traingles-card.png' : 'artwork.png', { type: 'image/png' });
}

export function ShareArt({
  label = 'Share',
  variant = 'outline',
  ...props
}: Artwork & { label?: string; variant?: 'outline' | 'ghost' }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant={variant} className="min-h-11">
          <Share2 />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}>
        <DialogTitle>Share artwork</DialogTitle>
        <ShareOptions {...props} />
      </DialogContent>
    </Dialog>
  );
}

function ShareOptions(props: Artwork) {
  const [framed, setFramed] = useState(false);
  return (
    <>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          className="size-5"
          checked={framed}
          onChange={(event) => setFramed(event.target.checked)}
        />
        Add a frame with traingles.com
      </label>
      <SharePreview key={String(framed)} {...props} framed={framed} />
    </>
  );
}

function SharePreview({ src, publicUrl, framed }: Artwork & { framed: boolean }) {
  const [preview, setPreview] = useState<{ file: File; url: string }>();
  const [message, setMessage] = useState('');
  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    renderPng(src, framed)
      .then((file) => {
        if (cancelled) return;
        url = URL.createObjectURL(file);
        setPreview({ file, url });
      })
      .catch(() => {
        if (!cancelled) setMessage('Could not prepare the image. Close and try again.');
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, framed]);
  if (!preview) return <p role="status">{message || 'Preparing image…'}</p>;
  const { file, url } = preview;
  const payload: ShareData = { files: [file], ...(publicUrl ? { url: publicUrl } : {}) };
  async function share() {
    try {
      await navigator.share(payload);
    } catch (error) {
      if (!isAbortError(error)) setMessage('Sharing failed. Download the image instead.');
    }
  }
  async function copy(link?: string) {
    try {
      if (link) await navigator.clipboard.writeText(link);
      else await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
      setMessage(link ? 'Link copied' : 'Image copied');
    } catch {
      setMessage(link ? link : 'Could not copy the image. Try Download.');
    }
  }
  return (
    <>
      <img
        src={url}
        className="h-[32dvh] w-full object-contain bg-muted"
        alt={framed ? 'Framed artwork' : 'Original artwork'}
      />
      {typeof navigator.share === 'function' && navigator.canShare?.(payload) && (
        <Button className="min-h-11" onClick={share}>
          <Share2 />
          {publicUrl ? 'Share image and link' : 'Share image'}
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="min-h-11 grow"
          onClick={() => downloadExportBlob(file, file.name)}
        >
          Download
        </Button>
        {typeof navigator.clipboard?.write === 'function' && typeof ClipboardItem !== 'undefined' && (
          <Button variant="outline" className="min-h-11 grow" onClick={() => copy()}>
            Copy image
          </Button>
        )}
        {publicUrl && (
          <Button variant="outline" className="min-h-11 grow" onClick={() => copy(publicUrl)}>
            Copy link
          </Button>
        )}
      </div>
      <p role="status" className="break-all text-muted-foreground">
        {message || publicUrl}
      </p>
    </>
  );
}
