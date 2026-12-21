import { type ExportSheetPreset, exportPresetLabel } from '@shared/rolls/feed';
import { toast } from 'sonner';
import {
  type ExportTarget,
  labExportBody,
  previewExportFilename,
  rollExportHref
} from './build-export-request';
import { type ExportSaveOutcome, saveExportBlob } from './share-export';
import { saveExportPreset } from './use-export-preset';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Export failed.';
}

export async function downloadExport(
  target: ExportTarget,
  preset: ExportSheetPreset
): Promise<ExportSaveOutcome> {
  const preview = previewExportFilename(preset, target);
  if (preview.error) throw new Error(preview.error);

  saveExportPreset(preset);

  if (target.kind === 'roll') {
    const response = await fetch(rollExportHref(target.rollId, preset, target.canvasWidth));
    if (!response.ok) throw new Error(await readError(response));
    const blob = await response.blob();
    const headerName = filenameFromContentDisposition(response.headers.get('content-disposition'));
    const filename = headerName || preview.filename;
    const outcome = await saveExportBlob(blob, { filename, title: target.title });

    if (preset.sidecar && outcome.kind !== 'cancelled') {
      const sidecar = await fetch(
        `/api/rolls/${encodeURIComponent(target.rollId)}.json?download=1&metadata=1${
          preset.prefix.trim() ? `&prefix=${encodeURIComponent(preset.prefix.trim())}` : ''
        }`
      );
      if (!sidecar.ok) throw new Error(await readError(sidecar));
      await saveExportBlob(await sidecar.blob(), {
        filename: filename.replace(/\.[^.]+$/, '.json'),
        title: target.title,
        allowShare: false
      });
    }
    return outcome;
  }

  const response = await fetch('/api/lab/export', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: '*/*' },
    body: JSON.stringify(labExportBody(target, preset))
  });
  if (!response.ok) throw new Error(await readError(response));
  const blob = await response.blob();
  const headerName = filenameFromContentDisposition(response.headers.get('content-disposition'));
  const filename = headerName || preview.filename;
  const outcome = await saveExportBlob(blob, { filename, title: target.title });

  if (preset.sidecar && outcome.kind !== 'cancelled') {
    const sidecar = await fetch('/api/lab/export', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: '*/*' },
      body: JSON.stringify({ ...labExportBody(target, preset), sidecar: true })
    });
    if (!sidecar.ok) throw new Error(await readError(sidecar));
    await saveExportBlob(await sidecar.blob(), {
      filename: filename.replace(/\.[^.]+$/, '.json'),
      title: target.title,
      allowShare: false
    });
  }
  return outcome;
}

export function toastExportSuccess(filename: string, preset: ExportSheetPreset) {
  toast(`Exported ${filename}`, { description: exportPresetLabel(preset) });
}

function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf?.[1]) {
    try {
      return decodeURIComponent(utf[1]);
    } catch {
      return utf[1];
    }
  }
  const plain = /filename="([^"]+)"/i.exec(header) || /filename=([^;]+)/i.exec(header);
  return plain?.[1]?.trim() || null;
}
