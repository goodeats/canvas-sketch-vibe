import { cn } from '@/lib/utils';

export function TriangleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn('size-5 shrink-0 text-brand', className)}>
      <path d="M24 4 44 42H4Z" fill="currentColor" />
    </svg>
  );
}

/** Styled visual for `APP_BRAND` in `shared/brand.ts` — keep the spelling identical. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('text-sm font-semibold tracking-tight text-sidebar-foreground', className)}>
      tr<span className="text-brand">AI</span>ngles
    </span>
  );
}
