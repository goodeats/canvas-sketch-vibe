import { Plus } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useFetcher } from 'react-router';
import { toast } from 'sonner';
import { Button } from './button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from './dialog';
import { StandaloneLink } from './standalone-link';

type CreateResult = { ok: true; message: string; href: string } | { ok: false; message: string };

export function useCreateItemDialog({
  item,
  description,
  disabled,
  fields
}: {
  item: string;
  description: string;
  disabled?: boolean;
  fields: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const fetcher = useFetcher<CreateResult>();
  const alert = useRef<HTMLParagraphElement>(null);
  const busy = fetcher.state !== 'idle';
  const result = fetcher.data;
  useEffect(() => {
    if (busy || !result) return;
    if (result.ok) {
      setOpen(false);
      toast.success(result.message, {
        id: 'studio-action',
        description: (
          <StandaloneLink to={result.href} onClick={() => toast.dismiss('studio-action')}>
            View {item}
          </StandaloneLink>
        )
      });
    } else {
      alert.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [busy, result, item]);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const header = useRef<HTMLButtonElement>(null);
  const button = (primary: boolean) => (
    <Button
      type="button"
      ref={primary ? header : undefined}
      aria-haspopup="dialog"
      className="min-h-11"
      disabled={busy}
      onClick={(event) => {
        trigger.current = event.currentTarget;
        fetcher.reset();
        setOpen(true);
      }}
    >
      <Plus aria-hidden="true" />
      New {item}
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
            <DialogTitle>New {item}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </div>
          <fetcher.Form method="post" aria-label={`New ${item}`} className="flex min-w-0 flex-col gap-3">
            <input type="hidden" name="intent" value="create" />
            {fields}
            <div className="flex flex-wrap gap-2 justify-end">
              <Button type="submit" className="min-h-11" disabled={busy || disabled}>
                {busy ? 'Creating…' : `Create ${item}`}
              </Button>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="min-h-11">
                  Cancel
                </Button>
              </DialogClose>
            </div>
            {!busy && result && !result.ok && (
              <p ref={alert} role="alert" className="text-destructive text-sm">
                {result.message}
              </p>
            )}
          </fetcher.Form>
        </DialogContent>
      </Dialog>
    )
  };
}
