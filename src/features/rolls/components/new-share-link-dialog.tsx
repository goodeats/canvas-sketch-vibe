import { ArtworkPicker } from '@features/studio/components/artwork-picker';
import type { ShareListItem } from '@shared/rolls/shares';
import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { RollShareControls } from './roll-share-controls';

export type ShareableRoll = { id: string; recipe: string; seed: string };

/** Pick a roll, then use the same share control as the roll page. */
export function useNewShareLinkDialog({
  rolls,
  shares,
  origin,
  onShareChange
}: {
  rolls: ShareableRoll[];
  shares: ShareListItem[];
  origin: string;
  onShareChange: (rollId: string, share: ShareListItem | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [rollId, setRollId] = useState<string>();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const header = useRef<HTMLButtonElement>(null);

  const button = (primary: boolean) => (
    <Button
      type="button"
      ref={primary ? header : undefined}
      aria-haspopup="dialog"
      className="min-h-11"
      onClick={(event) => {
        trigger.current = event.currentTarget;
        const unshared = rolls.find((roll) => !shares.some((share) => share.rollId === roll.id));
        setRollId((unshared ?? rolls[0])?.id);
        setOpen(true);
      }}
    >
      <Plus aria-hidden="true" />
      New share link
    </Button>
  );

  return {
    headerButton: button(true),
    emptyButton: button(false),
    dialog: (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (trigger.current?.isConnected ? trigger.current : header.current)?.focus();
          }}
          showCloseButton={false}
          className="max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain sm:max-w-2xl sm:max-h-[calc(100dvh-2rem)]"
        >
          <div className="space-y-1">
            <DialogTitle>New share link</DialogTitle>
            <DialogDescription>Choose a roll, then create its link.</DialogDescription>
          </div>
          {rollId ? (
            <>
              <div className="grid min-w-0 gap-1.5">
                <label htmlFor="share-roll" className="text-sm font-medium">
                  Roll
                </label>
                <ArtworkPicker id="share-roll" artworks={rolls} defaultValue={rollId} onChange={setRollId} />
              </div>
              <RollShareControls
                key={rollId}
                rollId={rollId}
                origin={origin}
                initialShare={shares.find((share) => share.rollId === rollId)}
                onShareChange={(share) => onShareChange(rollId, share)}
              />
            </>
          ) : null}
          <div className="flex justify-end">
            <DialogClose asChild>
              <Button type="button" variant="outline" className="min-h-11">
                Done
              </Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    )
  };
}
