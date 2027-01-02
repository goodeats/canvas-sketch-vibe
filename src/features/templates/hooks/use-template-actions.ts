import { usePostHog } from '@posthog/react';
import { useEffect } from 'react';
import { useActionData, useNavigation, useSubmit } from 'react-router-dom';
import { toast } from 'sonner';
import { intentFormData } from '@/lib/intent-form';
import type { TemplateDraft } from '../model/template-draft';

type TemplateActionData = { ok: true; message?: string } | { ok: false; message: string };

export function useTemplateActions() {
  const posthog = usePostHog();
  const submit = useSubmit();
  const navigation = useNavigation();
  const actionData = useActionData() as TemplateActionData | undefined;
  const pendingIntent = navigation.state === 'idle' ? null : navigation.formData?.get('intent');

  useEffect(() => {
    if (!actionData) {
      return;
    }
    if (actionData.ok === false) {
      toast.error(actionData.message);
    } else if (actionData.message) {
      toast.success(actionData.message);
    }
  }, [actionData]);

  const post = (event: string, intent: string, payload?: unknown) => {
    posthog.capture(event);
    submit(intentFormData(intent, payload), { method: 'post' });
  };

  return {
    isPending: Boolean(pendingIntent),
    isCreating: pendingIntent === 'create',
    isSaving: pendingIntent === 'save',
    isStartingSketch: pendingIntent === 'start-sketch',
    actionError: actionData?.ok === false ? actionData.message : null,
    handleCreate: (draft: TemplateDraft) => post('template_creation_submitted', 'create', draft),
    handleSave: (draft: TemplateDraft) => post('template_save_submitted', 'save', draft),
    handleDuplicate: (name: string) => post('template_duplicated', 'duplicate', { name }),
    handleRename: (name: string) => post('template_renamed', 'rename', { name }),
    handleDelete: () => post('template_deleted', 'delete'),
    handleStartSketch: () => post('template_sketch_started', 'start-sketch')
  };
}
