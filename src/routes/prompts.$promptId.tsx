import { PromptWorkspace } from '@features/generation/components/prompt-workspace';
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
  useLoaderData
} from 'react-router';
import { pageMeta } from '@/lib/page-meta';
import { notFound } from './http-data.server';
import { handlePromptAction } from './prompt-action.server';

export const meta: MetaFunction<typeof loader> = ({ data: loaded }) =>
  pageMeta(loaded?.item.name ?? 'Prompt');

export async function loader({ context, params, request }: LoaderFunctionArgs) {
  const promptId = params.promptId;
  if (!promptId) {
    notFound('Prompt not found.');
  }

  const catalog = context.imageGenerationService.getCatalog();
  const library = await context.imageGenerationService.listLibrary();
  const item = library.items.find((entry: { id: string }) => entry.id === promptId);
  if (!item) {
    notFound('Prompt not found.');
  }

  return {
    catalog,
    items: library.items,
    item,
    staging: new URL(request.url).hostname === 'staging.traingles.com'
  };
}

export function action(args: ActionFunctionArgs) {
  return handlePromptAction(args);
}

export function PromptDetailRoute() {
  const { catalog, items, item, staging } = useLoaderData<typeof loader>();
  return (
    <PromptWorkspace mode="detail" promptId={item.id} catalog={catalog} items={items} staging={staging} />
  );
}

export default PromptDetailRoute;
