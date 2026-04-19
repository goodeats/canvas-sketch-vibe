export async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ message: 'Request failed.' }));
    throw new Error(typeof payload.message === 'string' ? payload.message : 'Request failed.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  return parseJson<T>(await fetch(input, init));
}
