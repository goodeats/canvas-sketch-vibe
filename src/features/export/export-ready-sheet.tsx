import { Download, Share } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle
} from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import { type ReadyExport, shareReadyExport } from './share-export';

/**
 * Fallback after iOS rejects a delayed navigator.share() with NotAllowedError.
 * The File is already fetched, so Save to Photos invokes share() synchronously
 * inside the tap, and the preview can be long-pressed to save directly.
 */
export function ExportReadySheet({
  ready,
  onOpenChange,
  onShared,
  onCancelled
}: {
  ready: ReadyExport | null;
  onOpenChange: (open: boolean) => void;
  onShared?: (ready: ReadyExport) => void;
  onCancelled?: (ready: ReadyExport) => void;
}) {
  const isMobile = useIsMobile();
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setMessage('');
    if (!ready) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(ready.file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [ready]);

  function close() {
    onOpenChange(false);
  }

  function onSaveToPhotos() {
    if (!ready) return;
    setMessage('');
    // No awaits before this call: share() must run inside the tap gesture.
    void shareReadyExport(ready.file, ready.title).then((result) => {
      if (result === 'shared') {
        onShared?.(ready);
        close();
        return;
      }
      if (result === 'cancelled') {
        onCancelled?.(ready);
        close();
        return;
      }
      if (result === 'blocked') {
        setMessage('Could not open the share sheet. Long-press the image, or download the file.');
        return;
      }
      setMessage('Sharing files is not available here. Long-press the image, or download the file.');
    });
  }

  const body = ready ? (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="bg-mat flex max-h-[46dvh] min-w-0 items-center justify-center overflow-hidden rounded-lg border p-2">
        {objectUrl ? (
          <img src={objectUrl} alt={ready.filename} className="max-h-[42dvh] max-w-full object-contain" />
        ) : null}
      </div>
      <p className="text-muted-foreground text-sm">
        Tap Save to Photos to open the share sheet, or long-press the image and choose Save to Photos.
      </p>
      <p className="font-mono text-xs break-all">{ready.filename}</p>
      {message ? (
        <p className="text-destructive text-sm" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  ) : null;

  const actions = ready ? (
    <>
      <Button type="button" className="min-h-11 w-full" onClick={onSaveToPhotos}>
        <Share />
        Save to Photos
      </Button>
      <Button asChild variant="outline" className="min-h-11 w-full">
        <a href={objectUrl ?? undefined} download={ready.filename}>
          <Download />
          Download file
        </a>
      </Button>
    </>
  ) : null;

  if (isMobile) {
    return (
      <Drawer open={ready !== null} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[96dvh]">
          <DrawerHeader>
            <DrawerTitle>Ready to save</DrawerTitle>
            <DrawerDescription>{ready?.title ?? 'Your export is ready.'}</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pb-2">{body}</div>
          <DrawerFooter>{actions}</DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={ready !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ready to save</DialogTitle>
          <DialogDescription>{ready?.title ?? 'Your export is ready.'}</DialogDescription>
        </DialogHeader>
        {body}
        <DialogFooter>{actions}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
