import { useEffect } from 'react';
import { useActionData, useNavigation, useSubmit } from 'react-router-dom';
import { toast } from 'sonner';
import { intentFormData } from '@/lib/intent-form';

type PromptActionData = { ok: true; message?: string } | { ok: false; message: string };

export function usePromptActions() {
  const submit = useSubmit();
  const navigation = useNavigation();
  const actionData = useActionData() as PromptActionData | undefined;
  const busy = navigation.state !== 'idle';

  useEffect(() => {
    if (!actionData) {
      return;
    }
    if (actionData.ok === false) {
      toast.error(actionData.message);
    }
  }, [actionData]);

  return {
    isUpdating: busy,
    updatePrompt: (id: string, input: { name?: string; starred?: boolean }) => {
      submit(intentFormData('update', { id, input }), { method: 'post' });
    },
    deletePrompt: (id: string) => {
      submit(intentFormData('delete', { id }), { method: 'post' });
    }
  };
}
