import type { ComponentProps } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';

export function StandaloneLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      {...props}
      data-slot="standalone-link"
      className={cn(
        'inline-flex min-h-11 min-w-11 max-w-full items-center wrap-anywhere underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50',
        className
      )}
    />
  );
}
