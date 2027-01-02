import {
  buildSketchInputFromTemplate,
  buildTemplateInputFromSketch
} from '@shared/sketch/template-conversion';
import { parseTemplateNameInput } from '@shared/templates';
import { type ActionFunctionArgs, type AppLoadContext, data, redirect } from 'react-router';
import { readIntent } from '@/lib/intent-form';
import { NotFoundError, ValidationError } from '../../server/errors.js';
import { type ActionResult, actionFailure } from './http-data.server';

function readName(payload: unknown): string {
  try {
    return parseTemplateNameInput(payload).name;
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : 'Template name is required.');
  }
}

function readSketchId(payload: unknown): string {
  const sketchId = (payload as { sketchId?: unknown } | undefined)?.sketchId;
  if (typeof sketchId !== 'string' || !sketchId) {
    throw new ValidationError('Choose a sketch to save as a template.');
  }
  return sketchId;
}

/** Shared by the sketch editor's `save-as-template` and the templates page's `save-from-sketch`. */
export async function saveSketchAsTemplate(context: AppLoadContext, sketchId: string, payload: unknown) {
  const name = readName(payload);
  const sketch = await context.sketchService.getSketch(sketchId);
  if (!sketch) {
    throw new NotFoundError('Sketch not found.');
  }
  return context.templateService.createTemplate(buildTemplateInputFromSketch(sketch, name));
}

export async function handleTemplateAction({ request, context }: ActionFunctionArgs, templateId?: string) {
  const { intent, payload } = await readIntent(request);

  try {
    switch (intent) {
      case 'create': {
        const template = await context.templateService.createTemplate(payload);
        return redirect(`/templates/${template.id}`);
      }
      case 'save-from-sketch': {
        const template = await saveSketchAsTemplate(context, readSketchId(payload), payload);
        return redirect(`/templates/${template.id}`);
      }
    }

    if (!templateId) {
      return data({ ok: false, message: 'Choose a template first.' } satisfies ActionResult, { status: 400 });
    }

    switch (intent) {
      case 'save': {
        const template = await context.templateService.updateTemplate(templateId, payload);
        // A built-in saves as a new user template, which lives at its own URL.
        return template.id === templateId
          ? ({ ok: true, message: 'Template saved.' } satisfies ActionResult)
          : redirect(`/templates/${template.id}`);
      }
      case 'duplicate': {
        const template = await context.templateService.duplicateTemplate(templateId, payload);
        return redirect(`/templates/${template.id}`);
      }
      case 'rename': {
        const template = await context.templateService.renameTemplate(templateId, payload);
        return redirect(`/templates/${template.id}`);
      }
      case 'delete': {
        await context.templateService.deleteTemplate(templateId);
        return redirect('/templates');
      }
      case 'start-sketch': {
        const template = await context.templateService.getTemplate(templateId);
        if (!template) {
          throw new NotFoundError('Template not found.');
        }
        const sketch = await context.sketchService.createSketch(buildSketchInputFromTemplate(template));
        return redirect(`/sketches/${sketch.id}`);
      }
      default:
        return data({ ok: false, message: `Unknown intent: ${intent}` } satisfies ActionResult, {
          status: 400
        });
    }
  } catch (error) {
    return actionFailure(error, 'Could not update template.');
  }
}
