import type { RollFeedItem } from '@shared/rolls/feed';
import { RollArt } from './roll-art';

export function RollCard({
  roll,
  href,
  starred,
  pending,
  exportError,
  thumbnailSrc,
  onStar,
  onExport
}: {
  roll: RollFeedItem;
  href: string;
  starred: boolean;
  pending: boolean;
  exportError?: string;
  thumbnailSrc?: string;
  onStar: (starred: boolean) => void;
  onExport: (kind: 'png' | 'svg', width: string) => void;
}) {
  return (
    <RollArt
      roll={roll}
      href={href}
      starred={starred}
      pending={pending}
      exportError={exportError}
      thumbnailSrc={thumbnailSrc}
      onStar={onStar}
      onExport={(kind) => onExport(kind, '')}
    />
  );
}
