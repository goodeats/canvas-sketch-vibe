import { Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ExportReadySheet } from './export-ready-sheet';
import { type ReadyExport, saveExportBlob } from './share-export';

/** Save button for signed-out public artwork views (/s/:slug, /o/:slug). */
export function PublicImageSaveButton({
  imagePath,
  filename,
  title,
  className
}: {
  imagePath: string;
  filename: string;
  title: string;
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState<ReadyExport | null>(null);
  const [error, setError] = useState('');

  async function onSave() {
    setError('');
    setPending(true);
    try {
      const response = await fetch(imagePath, { headers: { accept: 'image/*' } });
      if (!response.ok) throw new Error('Could not load that image.');
      const outcome = await saveExportBlob(await response.blob(), { filename, title });
      if (outcome.kind === 'ready') setReady(outcome);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save that image.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className={className ?? 'flex flex-col items-start gap-1'}>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={pending}
          onClick={() => void onSave()}
        >
          <Download />
          {pending ? 'Preparing…' : 'Save image'}
        </Button>
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <ExportReadySheet
        ready={ready}
        onOpenChange={(open) => {
          if (!open) setReady(null);
        }}
      />
    </>
  );
}
