import { ChevronDownIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';

interface SketchWorkspaceDetailsMenuProps {
  sketchDescription?: string;
  sceneSummary: string;
  sketchType: string;
  filename: string;
}

export function SketchWorkspaceDetailsMenu({
  sketchDescription,
  sceneSummary,
  sketchType,
  filename
}: SketchWorkspaceDetailsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          Details
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {sketchDescription ? (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">{sketchDescription}</p>
        ) : null}
        <DropdownMenuItem disabled>{sceneSummary}</DropdownMenuItem>
        <DropdownMenuItem disabled>{sketchType}</DropdownMenuItem>
        <DropdownMenuItem disabled>{filename}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
