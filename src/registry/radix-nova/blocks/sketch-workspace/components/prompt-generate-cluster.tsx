import { Loader2Icon, SparklesIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export type PromptGenerateStatus = 'ready' | 'generating' | 'blocked';

function formatStatusLabel(status: PromptGenerateStatus): string {
  switch (status) {
    case 'generating':
      return 'Generating…';
    case 'blocked':
      return '';
    default:
      return 'Ready to generate';
  }
}

export interface PromptGenerateClusterProps {
  status: PromptGenerateStatus;
  canGenerate: boolean;
  isGenerating: boolean;
  onGenerate: () => void;
}

export function PromptGenerateCluster({
  status,
  canGenerate,
  isGenerating,
  onGenerate
}: PromptGenerateClusterProps) {
  return (
    <div className="flex items-center gap-2">
      {status !== 'blocked' ? (
        <Badge variant={status === 'ready' ? 'secondary' : 'outline'}>{formatStatusLabel(status)}</Badge>
      ) : null}
      <Button type="button" size="sm" disabled={!canGenerate || isGenerating} onClick={onGenerate}>
        {isGenerating ? (
          <>
            <Loader2Icon data-icon="inline-start" className="animate-spin" />
            Generating…
          </>
        ) : (
          <>
            <SparklesIcon data-icon="inline-start" />
            Generate
          </>
        )}
      </Button>
    </div>
  );
}
