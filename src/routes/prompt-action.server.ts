import { type ActionFunctionArgs, data, redirect } from 'react-router';
import { readIntent } from '@/lib/intent-form';
import { type ActionResult, actionFailure } from './http-data.server';

export async function handlePromptAction({ request, context }: ActionFunctionArgs) {
  const { intent, payload } = await readIntent(request);
  const body = payload && typeof payload === 'object' ? (payload as { id?: unknown; input?: unknown }) : {};
  const id = typeof body.id === 'string' ? body.id : undefined;

  try {
    switch (intent) {
      case 'update': {
        if (!id) {
          return data({ ok: false, message: 'No prompt to update.' } satisfies ActionResult, { status: 400 });
        }
        await context.imageGenerationService.updateLibraryItem(id, body.input);
        return { ok: true };
      }
      case 'delete': {
        if (!id) {
          return data({ ok: false, message: 'No prompt to delete.' } satisfies ActionResult, { status: 400 });
        }
        await context.imageGenerationService.deleteLibraryItem(id);
        const url = new URL(request.url);
        if (url.pathname === `/prompts/${id}`) {
          return redirect('/prompts');
        }
        return { ok: true };
      }
      default:
        return data({ ok: false, message: `Unknown intent: ${intent}` } satisfies ActionResult, {
          status: 400
        });
    }
  } catch (error) {
    return actionFailure(error, 'Could not update prompt.');
  }
}
