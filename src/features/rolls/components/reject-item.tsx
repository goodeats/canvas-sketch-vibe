import type { RollFeedItem } from '@shared/rolls/feed';
import { useRevalidator } from 'react-router';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
export function RejectItem({ roll }: { roll: RollFeedItem }) {
  const { revalidate } = useRevalidator();
  const rejected = roll.triageStatus === 'rejected';
  return (
    <DropdownMenuItem
      className="min-h-11"
      onSelect={async () => {
        try {
          const response = await fetch(`/api/rolls/${roll.id}/triage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: rejected ? (roll.batchId ? 'kept' : null) : 'rejected' })
          });
          if (!response.ok) throw Error((await response.json()).message);
          await revalidate();
        } catch (error) {
          window.alert(error instanceof Error ? error.message : 'Could not update roll');
        }
      }}
    >
      {rejected ? 'Restore' : 'Reject'}
    </DropdownMenuItem>
  );
}
