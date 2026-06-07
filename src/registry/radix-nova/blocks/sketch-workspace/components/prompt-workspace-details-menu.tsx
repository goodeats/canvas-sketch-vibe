import { ChevronDownIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';

export interface PromptWorkspaceDetailsMenuProps {
  promptText?: string;
  modelLabel?: string;
  filename?: string;
  dimensions?: string;
  providerLabel?: string;
}

export function PromptWorkspaceDetailsMenu({
  promptText,
  modelLabel,
  filename,
  dimensions,
  providerLabel
}: PromptWorkspaceDetailsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          Details
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {promptText ? (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">{promptText}</p>
        ) : null}
        {modelLabel ? <DropdownMenuItem disabled>{modelLabel}</DropdownMenuItem> : null}
        {providerLabel ? <DropdownMenuItem disabled>{providerLabel}</DropdownMenuItem> : null}
        {dimensions ? <DropdownMenuItem disabled>{dimensions}</DropdownMenuItem> : null}
        {filename ? <DropdownMenuItem disabled>{filename}</DropdownMenuItem> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
