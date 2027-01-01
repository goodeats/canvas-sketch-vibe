import type { LucideIcon } from 'lucide-react';
import { FileImageIcon, ShapesIcon, SparklesIcon } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export type WorkspaceMode = 'sketches' | 'prompts' | 'templates';

interface WorkspaceModeOption {
  id: WorkspaceMode;
  label: string;
  path: string;
  icon: LucideIcon;
}

export const WORKSPACE_MODE_OPTIONS: WorkspaceModeOption[] = [
  { id: 'sketches', label: 'Sketches', path: '/new', icon: FileImageIcon },
  { id: 'prompts', label: 'Prompts', path: '/prompts', icon: SparklesIcon },
  { id: 'templates', label: 'Templates', path: '/templates', icon: ShapesIcon }
];

export function resolveWorkspaceMode(pathname: string): WorkspaceMode {
  if (pathname.startsWith('/prompts')) {
    return 'prompts';
  }

  if (pathname.startsWith('/templates')) {
    return 'templates';
  }

  return 'sketches';
}

interface WorkspaceModeSelectProps {
  className?: string;
}

/** Scalable workspace picker — add modes via {@link WORKSPACE_MODE_OPTIONS}. */
export function WorkspaceModeSelect({ className }: WorkspaceModeSelectProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const mode = resolveWorkspaceMode(location.pathname);
  const activeOption =
    WORKSPACE_MODE_OPTIONS.find((option) => option.id === mode) ?? WORKSPACE_MODE_OPTIONS[0];
  const ActiveIcon = activeOption.icon;

  return (
    <div className={cn('space-y-2', className)}>
      <p className="px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Workspace</p>
      <div className="rounded-full border border-border/70 bg-muted/25 p-1 shadow-sm">
        <Select
          value={mode}
          onValueChange={(nextMode) => {
            const option = WORKSPACE_MODE_OPTIONS.find((entry) => entry.id === nextMode);
            if (option) {
              navigate(option.path);
            }
          }}
        >
          <SelectTrigger
            aria-label="Workspace"
            size="sm"
            className="h-9 w-full rounded-full border-0 bg-transparent px-3 shadow-none focus-visible:ring-0"
          >
            <SelectValue>
              <span className="flex items-center gap-2">
                <ActiveIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{activeOption.label}</span>
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start">
            {WORKSPACE_MODE_OPTIONS.map((option) => {
              const Icon = option.icon;

              return (
                <SelectItem key={option.id} value={option.id}>
                  <span className="flex items-center gap-2">
                    <Icon className="size-3.5 text-muted-foreground" />
                    {option.label}
                  </span>
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

/** @deprecated Use {@link WorkspaceModeSelect} in the left sidebar. */
export function WorkspaceModeToggle(props: WorkspaceModeSelectProps) {
  return <WorkspaceModeSelect {...props} />;
}
