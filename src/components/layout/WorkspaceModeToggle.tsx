import { useLocation, useNavigate } from 'react-router-dom';
import { FileImageIcon, SparklesIcon } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export type WorkspaceMode = 'sketches' | 'prompts';

export function resolveWorkspaceMode(pathname: string): WorkspaceMode {
  return pathname.startsWith('/prompts') ? 'prompts' : 'sketches';
}

interface WorkspaceModeToggleProps {
  className?: string;
}

export function WorkspaceModeToggle({ className }: WorkspaceModeToggleProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const mode = resolveWorkspaceMode(location.pathname);

  return (
    <Tabs
      value={mode}
      onValueChange={(nextMode) => {
        if (nextMode === 'prompts') {
          navigate('/prompts');
          return;
        }

        navigate('/');
      }}
      className={className}
    >
      <TabsList className="grid w-full grid-cols-2">
        <TabsTrigger value="sketches" className="gap-1.5">
          <FileImageIcon className="size-3.5" />
          Sketches
        </TabsTrigger>
        <TabsTrigger value="prompts" className="gap-1.5">
          <SparklesIcon className="size-3.5" />
          Prompts
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
