import { PromptWorkspace } from '@features/generation/components/prompt-workspace';
import { useParams } from 'react-router-dom';

export function PromptDetailRoute() {
  const { promptId } = useParams();

  return <PromptWorkspace mode="detail" promptId={promptId} />;
}

export default PromptDetailRoute;
