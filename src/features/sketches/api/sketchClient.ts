import type {
  CreateSketchInput,
  DuplicateSketchInput,
  RenameSketchInput,
  SketchDocument,
  UpdateSketchInput
} from '@shared/sketch';
import { requestJson } from './http';

const JSON_HEADERS = {
  'Content-Type': 'application/json'
} as const;

export async function fetchSketches(): Promise<SketchDocument[]> {
  return requestJson<SketchDocument[]>('/api/sketches');
}

export async function fetchSketch(id: string): Promise<SketchDocument> {
  return requestJson<SketchDocument>(`/api/sketches/${id}`);
}

export async function createSketch(input: CreateSketchInput): Promise<SketchDocument> {
  return requestJson<SketchDocument>('/api/sketches', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}

export async function updateSketch(id: string, input: UpdateSketchInput): Promise<SketchDocument> {
  return requestJson<SketchDocument>(`/api/sketches/${id}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}

export async function deleteSketch(id: string): Promise<void> {
  await requestJson<void>(`/api/sketches/${id}`, {
    method: 'DELETE'
  });
}

export async function duplicateSketch(id: string, input: DuplicateSketchInput): Promise<SketchDocument> {
  return requestJson<SketchDocument>(`/api/sketches/${id}/duplicate`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}

export async function renameSketch(id: string, input: RenameSketchInput): Promise<SketchDocument> {
  return requestJson<SketchDocument>(`/api/sketches/${id}/rename`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}
