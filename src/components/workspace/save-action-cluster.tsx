import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type SaveActionStatus = 'saved' | 'unsaved' | 'saving';

export function formatSaveActionStatusLabel(status: SaveActionStatus): string {
  switch (status) {
    case 'saved':
      return 'Saved';
    case 'saving':
      return 'Saving…';
    default:
      return 'Unsaved changes';
  }
}

export interface SaveActionClusterProps {
  status: SaveActionStatus;
  statusLabel?: string;
  primaryLabel: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  className?: string;
  /** When false, only the status badge shows (already saved / no action). */
  showPrimary?: boolean;
}

/**
 * Shared status badge + primary save/create button used by Lab and sketch save chrome.
 */
export function SaveActionCluster({
  status,
  statusLabel,
  primaryLabel,
  onPrimary,
  primaryDisabled = false,
  className,
  showPrimary = status !== 'saved'
}: SaveActionClusterProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Badge variant={status === 'saved' ? 'secondary' : 'outline'}>
        {statusLabel ?? formatSaveActionStatusLabel(status)}
      </Badge>
      {showPrimary ? (
        <Button type="button" size="sm" disabled={primaryDisabled || status === 'saving'} onClick={onPrimary}>
          {status === 'saving' ? 'Saving…' : primaryLabel}
        </Button>
      ) : null}
    </div>
  );
}
