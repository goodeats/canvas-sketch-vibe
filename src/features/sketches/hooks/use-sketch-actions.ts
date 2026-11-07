import type { SketchDraft } from '@shared/sketch';
import { useEffect } from 'react';
import { useActionData, useNavigation, useSubmit } from 'react-router-dom';
import { toast } from 'sonner';
import { intentFormData } from '@/lib/intent-form';
import { toCreateSketchInput, toUpdateSketchInput } from '../model/sketch-draft';

type SketchActionData = { ok: true; message?: string } | { ok: false; message: string };

export function useSketchActions() {
  const submit = useSubmit();
  const navigation = useNavigation();
  const actionData = useActionData() as SketchActionData | undefined;
  const intent = navigation.formData?.get('intent');
  const busy = navigation.state !== 'idle';

  useEffect(() => {
    if (!actionData) {
      return;
    }
    if (actionData.ok === false) {
      toast.error(actionData.message);
      return;
    }
    if (actionData.message) {
      toast.success(actionData.message);
    }
  }, [actionData]);

  return {
    isSaving: busy && intent === 'save',
    isCreating: busy && intent === 'create',
    isDuplicating: busy && intent === 'duplicate',
    isRenaming: busy && intent === 'rename',
    handleCreate: (draft: SketchDraft) => {
      submit(intentFormData('create', toCreateSketchInput(draft)), { method: 'post' });
    },
    handleSave: (draft: SketchDraft) => {
      submit(intentFormData('save', toUpdateSketchInput(draft)), { method: 'post' });
    },
    handleDelete: () => {
      submit(intentFormData('delete'), { method: 'post' });
    },
    handleDuplicate: (name: string) => {
      submit(intentFormData('duplicate', { name }), { method: 'post' });
    },
    handleRename: (name: string) => {
      submit(intentFormData('rename', { name }), { method: 'post' });
    },
    actionError: actionData?.ok === false ? actionData.message : null
  };
}
