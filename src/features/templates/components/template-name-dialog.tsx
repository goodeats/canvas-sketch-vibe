import { type RefObject, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface TemplateNameDialogProps {
  open: boolean;
  title: string;
  description: string;
  submitLabel: string;
  defaultName: string;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => void;
  /** Control that opened the dialog. Takes focus back when it closes. */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function TemplateNameDialog({
  open,
  title,
  description,
  submitLabel,
  defaultName,
  onOpenChange,
  onSubmit,
  returnFocusRef
}: TemplateNameDialogProps) {
  const [name, setName] = useState(defaultName);
  const trimmedName = name.trim();

  useEffect(() => {
    if (open) {
      setName(defaultName);
    }
  }, [defaultName, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (returnFocusRef?.current) {
            event.preventDefault();
            returnFocusRef.current.focus();
          }
        }}
      >
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            // Dialogs render in a portal, but React still bubbles submit to a form around the trigger.
            event.stopPropagation();
            if (!trimmedName) {
              return;
            }
            onOpenChange(false);
            onSubmit(trimmedName);
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="template-dialog-name">Template name</Label>
            <Input
              id="template-dialog-name"
              value={name}
              maxLength={120}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
              onFocus={(event) => event.target.select()}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!trimmedName}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
