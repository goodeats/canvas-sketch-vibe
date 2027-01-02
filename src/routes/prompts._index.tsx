import { PromptWorkspace } from '@features/generation/components/prompt-workspace';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { handlePromptAction } from './prompt-action.server';

export function meta() {
  return pageMeta('Prompts');
}

export async function loader({ context, request }: LoaderFunctionArgs) {
  const catalog = context.imageGenerationService.getCatalog();
  const library = await context.imageGenerationService.listLibrary();
  return {
    catalog,
    items: library.items,
    staging: new URL(request.url).hostname === 'staging.traingles.com'
  };
}

export function action(args: ActionFunctionArgs) {
  return handlePromptAction(args);
}

export function PromptsIndexRoute() {
  const { catalog, items, staging } = useLoaderData<typeof loader>();
  return <PromptWorkspace mode="list" catalog={catalog} items={items} staging={staging} />;
}

export default PromptsIndexRoute;
