export interface ExportShareNavigator {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data?: ShareData) => boolean;
  userAgent?: string;
  maxTouchPoints?: number;
  platform?: string;
}

export interface ExportDownloadAnchor {
  href: string;
  download: string;
  click(): void;
}

/** Browser boundaries, injectable so the decision flow can be unit tested without a DOM. */
export interface ExportSaveEnvironment {
  navigator?: ExportShareNavigator;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  createAnchor?: () => ExportDownloadAnchor;
  createFile?: (blob: Blob, filename: string, mimeType: string) => File;
}

export interface ReadyExport {
  filename: string;
  title: string;
  file: File;
}

export type ExportSaveOutcome =
  | { kind: 'shared'; filename: string }
  | { kind: 'downloaded'; filename: string }
  | { kind: 'cancelled'; filename: string }
  | ({ kind: 'ready' } & ReadyExport);

export interface SaveExportOptions {
  filename: string;
  title?: string;
  mimeType?: string;
  /** Sidecars stay on the direct download path even on mobile. */
  allowShare?: boolean;
}

interface ResolvedEnvironment {
  navigator: ExportShareNavigator;
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
  createAnchor: () => ExportDownloadAnchor;
  createFile: (blob: Blob, filename: string, mimeType: string) => File;
}

function resolveEnvironment(env: ExportSaveEnvironment = {}): ResolvedEnvironment {
  const navigator =
    env.navigator ?? (typeof globalThis.navigator !== 'undefined' ? globalThis.navigator : {});
  return {
    navigator,
    createObjectURL:
      env.createObjectURL ??
      ((blob) => {
        if (typeof URL.createObjectURL !== 'function') {
          throw new Error('Could not create a download URL.');
        }
        return URL.createObjectURL(blob);
      }),
    revokeObjectURL:
      env.revokeObjectURL ??
      ((url) => {
        if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
      }),
    createAnchor:
      env.createAnchor ??
      (() => {
        if (typeof document === 'undefined') {
          throw new Error('Could not start a download.');
        }
        const anchor = document.createElement('a');
        anchor.rel = 'noopener';
        return anchor;
      }),
    createFile:
      env.createFile ?? ((blob, filename, mimeType) => new File([blob], filename, { type: mimeType }))
  };
}

export function mimeTypeForFilename(filename: string): string {
  const extension = filename.split('.').pop()?.toLowerCase() ?? '';
  switch (extension) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'svg':
      return 'image/svg+xml';
    case 'json':
      return 'application/json';
    default:
      return 'application/octet-stream';
  }
}

/**
 * True only on phones/tablets. Desktop browsers also implement navigator.share,
 * but desktop exports should keep saving straight to Downloads.
 */
export function isMobileShareDevice(
  nav: Pick<ExportShareNavigator, 'userAgent' | 'maxTouchPoints' | 'platform'> = {}
): boolean {
  const userAgent = nav.userAgent ?? '';
  if (/Android|iPhone|iPad|iPod|Mobile|CriOS|FxiOS/i.test(userAgent)) return true;
  // iPadOS requests desktop sites by default: MacIntel plus multi-touch.
  return nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1;
}

export function canShareExportFile(
  file: Pick<File, 'name' | 'type'>,
  nav: ExportShareNavigator = {}
): boolean {
  if (!isMobileShareDevice(nav)) return false;
  if (typeof nav.share !== 'function') return false;
  if (typeof nav.canShare !== 'function') return false;
  try {
    return nav.canShare({ files: [file as File] }) === true;
  } catch {
    return false;
  }
}

export function isAbortError(error: unknown): boolean {
  return readErrorName(error) === 'AbortError';
}

export function isNotAllowedError(error: unknown): boolean {
  return readErrorName(error) === 'NotAllowedError';
}

function readErrorName(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('name' in error)) return null;
  const name = (error as { name?: unknown }).name;
  return typeof name === 'string' ? name : null;
}

function triggerBlobDownload(blob: Blob, filename: string, env: ResolvedEnvironment): void {
  const url = env.createObjectURL(blob);
  try {
    const anchor = env.createAnchor();
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
  } finally {
    env.revokeObjectURL(url);
  }
}

/**
 * Save one client-side export. On mobile with file sharing available this opens
 * the native share sheet (Save Image → Photos); desktop and unsupported
 * browsers keep the direct download. If iOS rejects a delayed share with
 * NotAllowedError, return a ready File so the UI can offer a fresh one-tap
 * share button plus long-press preview.
 */
export async function saveExportBlob(
  blob: Blob,
  options: SaveExportOptions,
  env?: ExportSaveEnvironment
): Promise<ExportSaveOutcome> {
  const resolved = resolveEnvironment(env);
  const filename = options.filename;
  const mimeType = options.mimeType || blob.type || mimeTypeForFilename(filename);
  const title = options.title ?? filename;

  if (options.allowShare !== false) {
    const file = resolved.createFile(blob, filename, mimeType);
    if (canShareExportFile(file, resolved.navigator)) {
      try {
        await resolved.navigator.share?.({ files: [file], title });
        return { kind: 'shared', filename };
      } catch (error) {
        if (isAbortError(error)) return { kind: 'cancelled', filename };
        if (isNotAllowedError(error)) return { kind: 'ready', filename, title, file };
        // Any other share failure falls through to a normal download.
      }
    }
  }

  triggerBlobDownload(blob, filename, resolved);
  return { kind: 'downloaded', filename };
}

export type ShareReadyOutcome = 'shared' | 'cancelled' | 'blocked' | 'unavailable';

/**
 * Share an already-fetched File. Call synchronously from the click handler so
 * iOS still sees the user gesture.
 */
export async function shareReadyExport(
  file: File,
  title: string,
  env?: ExportSaveEnvironment
): Promise<ShareReadyOutcome> {
  const resolved = resolveEnvironment(env);
  if (!canShareExportFile(file, resolved.navigator)) return 'unavailable';
  try {
    await resolved.navigator.share?.({ files: [file], title });
    return 'shared';
  } catch (error) {
    if (isAbortError(error)) return 'cancelled';
    if (isNotAllowedError(error)) return 'blocked';
    return 'unavailable';
  }
}

export function downloadExportBlob(blob: Blob, filename: string, env?: ExportSaveEnvironment): void {
  triggerBlobDownload(blob, filename, resolveEnvironment(env));
}
