import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Slider({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      {...props}
      type="range"
      data-slot="slider"
      className={cn('min-h-11 min-w-11 cursor-pointer disabled:cursor-not-allowed', className)}
    />
  );
}
