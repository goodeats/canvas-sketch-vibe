export async function readIntent(request: Request): Promise<{ intent: string; payload: unknown }> {
  const formData = await request.formData();
  const intent = String(formData.get('intent') ?? '');
  const raw = formData.get('payload');
  if (typeof raw !== 'string' || raw.length === 0) {
    return { intent, payload: undefined };
  }

  return { intent, payload: JSON.parse(raw) as unknown };
}

export function intentFormData(intent: string, payload?: unknown): FormData {
  const formData = new FormData();
  formData.set('intent', intent);
  if (payload !== undefined) {
    formData.set('payload', JSON.stringify(payload));
  }
  return formData;
}
