import type { RefObject } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog';

interface ConfirmDeleteTemplateDialogProps {
  open: boolean;
  templateName: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function ConfirmDeleteTemplateDialog({
  open,
  templateName,
  onOpenChange,
  onConfirm,
  returnFocusRef
}: ConfirmDeleteTemplateDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        size="sm"
        onCloseAutoFocus={(event) => {
          if (returnFocusRef?.current) {
            event.preventDefault();
            returnFocusRef.current.focus();
          }
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {templateName}?</AlertDialogTitle>
          <AlertDialogDescription>
            You can't undo this. Sketches you started from it keep their own copy of the shape.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Delete template
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
