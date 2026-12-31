import type { ReactNode } from 'react';

export function JustifiedGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="justified-grid grid! auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(100%,9rem),1fr))]! md:grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))]!">
      {children}
    </ul>
  );
}

export function JustifiedItem({ children }: { children: ReactNode }) {
  return <li className="justified-item aspect-auto!">{children}</li>;
}

export function ArtworkMetadata({
  title,
  date,
  children
}: {
  title: string;
  date: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col gap-1 bg-card px-2 pt-2 text-sm text-card-foreground [overflow-wrap:anywhere]">
      <p className="font-medium">{title}</p>
      {date}
      {children}
    </div>
  );
}
