import type { CSSProperties, ReactNode } from 'react';

export function JustifiedGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="justified-grid">
      {children}
      <li className="justified-filler" aria-hidden="true" />
    </ul>
  );
}

export function JustifiedItem({ ratio, children }: { ratio: number; children: ReactNode }) {
  return (
    <li className="justified-item" style={{ '--ar': ratio } as CSSProperties}>
      {children}
    </li>
  );
}
