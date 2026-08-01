import { useParams } from 'react-router-dom';
import { PromptWorkspace } from '@features/generation/components/prompt-workspace';

export function PromptDetailRoute() {
  const { promptId } = useParams();

  return <PromptWorkspace mode="detail" promptId={promptId} />;
}
