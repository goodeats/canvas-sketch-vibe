import type {
  CreateSketchInput,
  DuplicateSketchInput,
  RenameSketchInput,
  SketchAssetUploadResult,
  SketchListItem,
  UpdateSketchInput
} from '@shared/sketch';
import { requestJson } from './http';

const JSON_HEADERS = {
  'Content-Type': 'application/json'
} as const;

export async function fetchSketches(): Promise<SketchListItem[]> {
  return requestJson<SketchListItem[]>('/api/sketches');
}

export async function fetchSketch(id: string): Promise<SketchListItem> {
  return requestJson<SketchListItem>(`/api/sketches/${id}`);
}

export async function createSketch(input: CreateSketchInput): Promise<SketchListItem> {
  return requestJson<SketchListItem>('/api/sketches', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}

export async function updateSketch(id: string, input: UpdateSketchInput): Promise<SketchListItem> {
  return requestJson<SketchListItem>(`/api/sketches/${id}`, {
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

export async function duplicateSketch(id: string, input: DuplicateSketchInput): Promise<SketchListItem> {
  return requestJson<SketchListItem>(`/api/sketches/${id}/duplicate`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}

export async function renameSketch(id: string, input: RenameSketchInput): Promise<SketchListItem> {
  return requestJson<SketchListItem>(`/api/sketches/${id}/rename`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(input)
  });
}

export async function uploadSketchAsset(sketchId: string, file: File): Promise<SketchAssetUploadResult> {
  const formData = new FormData();
  formData.append('file', file);

  return requestJson<SketchAssetUploadResult>(`/api/sketches/${encodeURIComponent(sketchId)}/assets`, {
    method: 'POST',
    body: formData
  });
}

export async function deleteSketchAsset(sketchId: string, filename: string): Promise<void> {
  await requestJson<void>(
    `/api/sketches/${encodeURIComponent(sketchId)}/assets/${encodeURIComponent(filename)}`,
    { method: 'DELETE' }
  );
}
