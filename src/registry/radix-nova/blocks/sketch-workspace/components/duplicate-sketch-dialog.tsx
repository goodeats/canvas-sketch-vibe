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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface DuplicateSketchDialogProps {
  open: boolean;
  defaultName: string;
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => Promise<void> | void;
}

export function DuplicateSketchDialog({
  open,
  defaultName,
  isSubmitting,
  onOpenChange,
  onSubmit
}: DuplicateSketchDialogProps) {
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    if (open) {
      setName(defaultName);
    }
  }, [defaultName, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Duplicate sketch</DialogTitle>
          <DialogDescription>
            Create a new JSON sketch file based on the currently selected sketch.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="duplicate-sketch-name">New sketch name</Label>
          <Input
            id="duplicate-sketch-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void onSubmit(name);
              }
            }}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void onSubmit(name)} disabled={isSubmitting || !name.trim()}>
            {isSubmitting ? 'Duplicating...' : 'Duplicate Sketch'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
