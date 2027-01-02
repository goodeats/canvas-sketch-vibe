import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/utils';
import { inspectorRowActionClass } from '../inspector-row-surface';

export interface VisibilityToggleProps {
  visible: boolean;
  onVisibleChange: (visible: boolean) => void;
  /** Accessible name; defaults to Hide/Show. */
  label?: string;
  /** Compact rail button for design-variant rows; comfortable for Lab layer rows. */
  density?: 'compact' | 'comfortable';
  className?: string;
}

/**
 * Shared eye toggle for Lab layer rows and sketch design-variant rows.
 */
export function VisibilityToggle({
  visible,
  onVisibleChange,
  label,
  density = 'compact',
  className
}: VisibilityToggleProps) {
  const resolvedLabel = label ?? (visible ? 'Hide' : 'Show');

  if (density === 'comfortable') {
    return (
      <IconButton
        type="button"
        variant="ghost"
        className={cn('min-h-11 min-w-11 px-1.5', className)}
        aria-pressed={visible}
        label={resolvedLabel}
        onClick={() => onVisibleChange(!visible)}
      >
        {visible ? <EyeIcon /> : <EyeOffIcon />}
      </IconButton>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className={cn(inspectorRowActionClass, className)}
      aria-label={resolvedLabel}
      aria-pressed={visible}
      onClick={() => onVisibleChange(!visible)}
    >
      {visible ? <EyeIcon className="size-3.5" /> : <EyeOffIcon className="size-3.5" />}
    </Button>
  );
}
