import { PromptWorkspace } from '@features/generation/components/prompt-workspace';
import { type ActionFunctionArgs, type LoaderFunctionArgs, useLoaderData } from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { handlePromptAction } from './prompt-action.server';

export function meta() {
  return pageMeta('Prompts');
}

export async function loader({ context }: LoaderFunctionArgs) {
  const catalog = context.imageGenerationService.getCatalog();
  const library = await context.imageGenerationService.listLibrary();
  return { catalog, items: library.items };
}

export function action(args: ActionFunctionArgs) {
  return handlePromptAction(args);
}

export function PromptsIndexRoute() {
  const { catalog, items } = useLoaderData<typeof loader>();
  return <PromptWorkspace mode="list" catalog={catalog} items={items} />;
}

export default PromptsIndexRoute;
