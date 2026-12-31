import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

type Result = { ok: boolean; message: string };

export function StudioMain({ result, children }: { result?: Result | null; children: ReactNode }) {
  const submitted = useRef<HTMLFormElement | null>(null);
  const [failure, setFailure] = useState<{ form: HTMLFormElement; message: string } | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const form = submitted.current;
    if (!result || !form) return;
    submitted.current = null;
    if (result.ok) {
      toast.success(result.message, { id: 'studio-action' });
      if (new FormData(form).get('intent') === 'create') form.reset();
    } else if (form.isConnected) {
      setFailure({ form, message: result.message });
    } else {
      toast.error(result.message);
    }
  }, [result]);

  useEffect(() => {
    if (failure) alert.current?.scrollIntoView({ block: 'nearest' });
  }, [failure]);

  return (
    <main
      className="flex min-w-0 flex-col gap-6 p-4 md:p-6"
      onSubmitCapture={(event) => {
        if (event.target instanceof HTMLFormElement) {
          submitted.current = event.target;
          setFailure(null);
        }
      }}
    >
      {children}
      {failure &&
        createPortal(
          <p ref={alert} role="alert" className="text-destructive scroll-mt-14 text-sm">
            {failure.message}
          </p>,
          failure.form
        )}
    </main>
  );
}
