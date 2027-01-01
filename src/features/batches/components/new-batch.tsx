import { ArtworkPicker } from '@features/studio/components/artwork-picker';
import type { RollFeedPage } from '@shared/rolls/feed';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { UnavailableState } from '@/components/ui/unavailable-state';

type Props = { aiAvailable: boolean; recent: { id: string; recipe: string; seed?: string }[] };
export function NewBatch({ aiAvailable, recent }: Props) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button size="comfortable">New batch</Button>
      </DialogTrigger>
      <DialogContent showCloseButton={!busy} className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogTitle>New batch</DialogTitle>
        <DialogDescription>Each variation is saved as a roll.</DialogDescription>
        <BatchForm aiAvailable={aiAvailable} recent={recent} busy={busy} setBusy={setBusy} />
      </DialogContent>
    </Dialog>
  );
}

function BatchForm({
  aiAvailable,
  recent,
  busy,
  setBusy
}: Props & { busy: boolean; setBusy: (value: boolean) => void }) {
  const navigate = useNavigate();
  const [edit, setEdit] = useState(!aiAvailable);
  const [roll, setRoll] = useState(recent[0]?.id);
  const [seeds, setSeeds] = useState<Map<string, string>>();
  useEffect(() => {
    if (!edit || !recent.length || seeds || recent.every((item) => item.seed)) return;
    const controller = new AbortController();
    fetch('/api/rolls?limit=12', { signal: controller.signal })
      .then((response) => response.json())
      .then(({ rolls }: RollFeedPage) => setSeeds(new Map(rolls.map((item) => [item.id, item.seed]))))
      .catch(() => {
        if (!controller.signal.aborted) setSeeds(new Map());
      });
    return () => controller.abort();
  }, [edit, recent, seeds]);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState<{ message: string; batchId?: string }>();
  const seedsOnly = edit && !prompt.trim();
  const canRun = edit ? Boolean(roll) && (seedsOnly || aiAvailable) : aiAvailable && Boolean(prompt.trim());
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || !canRun) return;
        const values = new FormData(event.currentTarget);
        setBusy(true);
        setError(undefined);
        try {
          const response = await fetch('/api/batches', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt,
              rollId: edit ? roll : undefined,
              count: Number(values.get('count')),
              aspect: values.get('aspect') ?? 'square',
              variation: seedsOnly ? 'seeds' : values.get('variation')
            })
          });
          const data = await response.json();
          if (!response.ok) {
            setError({
              message: data.message ?? 'Could not create the batch. Check your sign-in and try again.',
              batchId: data.batchId
            });
            return;
          }
          await navigate(`/batches/${data.batchId}`);
        } catch {
          setError({ message: 'Connection lost. Check your batches before trying again.' });
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        {!aiAvailable && (
          <UnavailableState title="AI prompts and edits are unavailable">
            {recent.length
              ? 'Choose a roll to try different seeds with the same recipe and canvas.'
              : 'Save a roll first to try different seeds.'}
          </UnavailableState>
        )}
        <div className="grid grid-cols-2 gap-2">
          {[false, true].map((mode) => (
            <Button
              key={String(mode)}
              disabled={!mode && !aiAvailable}
              type="button"
              size="comfortable"
              variant={edit === mode ? 'secondary' : 'outline'}
              aria-pressed={edit === mode}
              onClick={() => {
                setEdit(mode);
                setError(undefined);
              }}
            >
              {mode ? 'From roll' : 'From prompt'}
            </Button>
          ))}
        </div>
        {edit &&
          (recent.length ? (
            <div className="grid min-w-0 gap-2">
              <label htmlFor="batch-roll">Source roll</label>
              <ArtworkPicker
                id="batch-roll"
                artworks={recent.map((item) => ({ ...item, seed: item.seed ?? seeds?.get(item.id) }))}
                loading={!seeds && recent.some((item) => !item.seed)}
                defaultValue={roll}
                onChange={setRoll}
              />
              {seeds && recent.some((item) => !item.seed && !seeds.has(item.id)) && (
                <p className="text-sm text-muted-foreground">
                  Some seeds could not be loaded. Search by name or reopen the batch form to retry.
                </p>
              )}
            </div>
          ) : (
            aiAvailable && <p>Save a roll first or start from a prompt.</p>
          ))}
        {aiAvailable && (
          <label htmlFor="batch-prompt" className="grid gap-2">
            {edit ? 'What should change? (optional)' : 'Art direction'}
            <Textarea
              id="batch-prompt"
              required={!edit}
              maxLength={4000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="min-h-24"
              placeholder={
                edit
                  ? 'Keep the shapes, shift the palette to dusk'
                  : 'Small coral triangles drifting across a deep blue field'
              }
            />
            {edit && (
              <span className="text-sm text-muted-foreground">
                Leave blank to vary only the seeds. Add a description for an AI edit.
              </span>
            )}
          </label>
        )}
        {!edit && (
          <label className="grid gap-1">
            Canvas
            <select name="aspect" className="h-11 rounded-md border bg-background px-2">
              <option value="square">Square · 1080 × 1080</option>
              <option value="portrait">Portrait · 1080 × 1350</option>
              <option value="landscape">Landscape · 1440 × 1080</option>
            </select>
          </label>
        )}
        <div className="grid grid-cols-[1fr_2fr] gap-3">
          <label className="grid gap-1">
            Rolls
            <select name="count" className="h-11 rounded-md border bg-background px-2">
              {[6, 12, 24].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Variation
            <select
              key={String(seedsOnly)}
              disabled={seedsOnly}
              name="variation"
              className="h-11 min-w-0 rounded-md border bg-background px-2"
            >
              <option value="seeds">Different seeds</option>
              <option value="angle">Rotate first layer</option>
            </select>
          </label>
        </div>
        {error && (
          <p role="alert">
            {error.message}{' '}
            {error.batchId && (
              <Link className="underline" to={`/batches/${error.batchId}`}>
                Open batch
              </Link>
            )}
          </p>
        )}
        <Button size="comfortable" disabled={!canRun} type="submit">
          {busy ? 'Preparing recipe and saving rolls…' : 'Run batch'}
        </Button>
      </fieldset>
    </form>
  );
}

export function EmptyBatches() {
  return (
    <p className="py-8 text-muted-foreground">
      A batch creates several variations of one artwork. Review each roll and decide which to keep or reject.
    </p>
  );
}
