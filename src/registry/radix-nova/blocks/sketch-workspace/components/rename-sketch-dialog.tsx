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

interface RenameSketchDialogProps {
  open: boolean;
  defaultName: string;
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string) => Promise<void> | void;
}

export function RenameSketchDialog({
  open,
  defaultName,
  isSubmitting,
  onOpenChange,
  onSubmit
}: RenameSketchDialogProps) {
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
          <DialogTitle>Rename sketch</DialogTitle>
          <DialogDescription>
            Update the sketch title and sync the underlying filename/id if needed.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="rename-sketch-name">Sketch name</Label>
          <Input
            id="rename-sketch-name"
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
            {isSubmitting ? 'Renaming...' : 'Rename Sketch'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
