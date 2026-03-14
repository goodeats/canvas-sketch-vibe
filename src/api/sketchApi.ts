import type {
  CreateSketchInput,
  DuplicateSketchInput,
  RenameSketchInput,
  SketchDocument,
  UpdateSketchInput
} from '../../shared/sketch';

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ message: 'Request failed.' }));
    throw new Error(typeof payload.message === 'string' ? payload.message : 'Request failed.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function fetchSketches(): Promise<SketchDocument[]> {
  return parseJson<SketchDocument[]>(await fetch('/api/sketches'));
}

export async function createSketch(input: CreateSketchInput): Promise<SketchDocument> {
  return parseJson<SketchDocument>(await fetch('/api/sketches', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(input)
  }));
}

export async function updateSketch(id: string, input: UpdateSketchInput): Promise<SketchDocument> {
  return parseJson<SketchDocument>(await fetch(`/api/sketches/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(input)
  }));
}

export async function deleteSketch(id: string): Promise<void> {
  await parseJson<void>(await fetch(`/api/sketches/${id}`, {
    method: 'DELETE'
  }));
}

export async function duplicateSketch(id: string, input: DuplicateSketchInput): Promise<SketchDocument> {
  return parseJson<SketchDocument>(await fetch(`/api/sketches/${id}/duplicate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(input)
  }));
}

export async function renameSketch(id: string, input: RenameSketchInput): Promise<SketchDocument> {
  return parseJson<SketchDocument>(await fetch(`/api/sketches/${id}/rename`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(input)
  }));
}
