import { Link2Icon, Unlink2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface SidebarInheritToggleProps {
  inherited: boolean;
  onToggle: (inherited: boolean) => void;
}

export function SidebarInheritToggle({ inherited, onToggle }: SidebarInheritToggleProps) {
  return (
    <Button
      type="button"
      variant={inherited ? 'ghost' : 'secondary'}
      size="icon-sm"
      aria-label={
        inherited
          ? 'Inheriting sketch defaults (click to override on this layer)'
          : 'Using layer-specific values (click to inherit sketch defaults)'
      }
      title={
        inherited
          ? 'Inherit — follows sketch defaults'
          : 'Override — this layer has its own values'
      }
      onClick={() => onToggle(!inherited)}
    >
      {inherited ? <Link2Icon className="size-3.5" /> : <Unlink2Icon className="size-3.5" />}
    </Button>
  );
}
