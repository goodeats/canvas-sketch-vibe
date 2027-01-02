import { type ActionFunctionArgs, data, redirect } from 'react-router';
import { readIntent } from '@/lib/intent-form';
import { type ActionResult, actionFailure } from './http-data.server';
import { saveSketchAsTemplate } from './template-action.server';

export async function handleSketchAction({ request, context }: ActionFunctionArgs, sketchId?: string) {
  const { intent, payload } = await readIntent(request);

  try {
    switch (intent) {
      case 'create': {
        const sketch = await context.sketchService.createSketch(payload);
        return redirect(`/sketches/${sketch.id}`);
      }
      case 'save': {
        if (!sketchId) {
          return data({ ok: false, message: 'No sketch to save.' } satisfies ActionResult, { status: 400 });
        }
        await context.sketchService.updateSketch(sketchId, payload);
        return { ok: true, message: 'Sketch saved.' };
      }
      case 'delete': {
        if (!sketchId) {
          return data({ ok: false, message: 'No sketch to delete.' } satisfies ActionResult, { status: 400 });
        }
        await context.sketchService.deleteSketch(sketchId);
        const remaining = await context.sketchService.listSketches();
        return redirect(remaining[0] ? `/sketches/${remaining[0].id}` : '/');
      }
      case 'duplicate': {
        if (!sketchId) {
          return data({ ok: false, message: 'No sketch to duplicate.' } satisfies ActionResult, {
            status: 400
          });
        }
        const sketch = await context.sketchService.duplicateSketch(sketchId, payload);
        return redirect(`/sketches/${sketch.id}`);
      }
      case 'rename': {
        if (!sketchId) {
          return data({ ok: false, message: 'No sketch to rename.' } satisfies ActionResult, { status: 400 });
        }
        const sketch = await context.sketchService.renameSketch(sketchId, payload);
        return redirect(`/sketches/${sketch.id}`);
      }
      case 'save-as-template': {
        if (!sketchId) {
          return data({ ok: false, message: 'Create the sketch first.' } satisfies ActionResult, {
            status: 400
          });
        }
        const template = await saveSketchAsTemplate(context, sketchId, payload);
        return redirect(`/templates/${template.id}`);
      }
      default:
        return data({ ok: false, message: `Unknown intent: ${intent}` } satisfies ActionResult, {
          status: 400
        });
    }
  } catch (error) {
    return actionFailure(error, 'Could not update sketch.');
  }
}
