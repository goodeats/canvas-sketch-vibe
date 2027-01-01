import { Skeleton } from './skeleton';

export function PreviewLoading({ label = 'Preparing preview…' }: { label?: string }) {
  return (
    <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center bg-background">
      <Skeleton aria-hidden="true" className="size-[85%] rounded-lg motion-reduce:animate-none" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
