import { createHash } from 'node:crypto';
import {
  HOSTED_SEQUENCE_FRAME_CAP,
  HOSTED_SEQUENCE_FRAME_MAX_BYTES,
  HOSTED_SEQUENCE_TOTAL_MAX_BYTES,
  type SequenceSourceFrame
} from '@canvas-sketch-vibe/triangle-core/sequence';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { McpCallerError } from './mcp-caller-error.js';
import { SafeFetchError, safeHttpsFetch } from './safe-https-fetch.js';
import { throwIfAborted } from './server-helpers.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

export { HOSTED_SEQUENCE_FRAME_CAP, HOSTED_SEQUENCE_FRAME_MAX_BYTES, HOSTED_SEQUENCE_TOTAL_MAX_BYTES };

/** Invalid or over-budget sequence frame input. Caller-facing MCP tool error. */
export class SequenceFrameError extends McpCallerError {
  constructor(message: string) {
    super(message);
    this.name = 'SequenceFrameError';
  }
}

function isPng(bytes: Buffer): boolean {
  return bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE);
}

function isJpeg(bytes: Buffer): boolean {
  return bytes.length >= 3 && bytes.subarray(0, 3).equals(JPEG_SIGNATURE);
}

/** Convert JPEG source bytes to a PNG buffer for the sequence fit/render path. */
export function jpegToPngBytes(bytes: Buffer, label: string): Buffer {
  let decoded: { width: number; height: number; data: Uint8Array };
  try {
    decoded = jpeg.decode(bytes, { maxMemoryUsageInMB: 64, useTArray: true });
  } catch (error) {
    throw new SequenceFrameError(
      `triangle sequence: ${label} is not a readable JPEG (${(error as Error).message})`
    );
  }
  if (decoded.width < 1 || decoded.height < 1) {
    throw new SequenceFrameError(`triangle sequence: ${label} must be at least 1×1`);
  }
  const png = new PNG({ width: decoded.width, height: decoded.height });
  png.data = Buffer.from(decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength);
  return PNG.sync.write(png, { deflateLevel: 9 });
}

/**
 * Normalize source bytes to PNG for `runSequenceFromFrames`.
 * `sourceFrameHash` stays the sha256 of the original bytes (before this conversion and fit).
 */
export function normalizeSourceFrameBytes(bytes: Buffer, label: string): Buffer {
  if (isPng(bytes)) return bytes;
  if (isJpeg(bytes)) return jpegToPngBytes(bytes, label);
  throw new SequenceFrameError(`triangle sequence: ${label} must be PNG or JPEG`);
}

function decodeBase64Payload(value: string, label: string): Buffer {
  const trimmed = value.trim();
  const dataUri = /^data:image\/(png|jpeg|jpg);base64,(.+)$/i.exec(trimmed);
  const payload = dataUri?.[2] ?? trimmed;
  if (!/^[A-Za-z0-9+/=\s]+$/.test(payload)) {
    throw new SequenceFrameError(`triangle sequence: ${label} is not valid base64 image data`);
  }
  return Buffer.from(payload.replace(/\s+/g, ''), 'base64');
}

function assertFrameSize(bytes: Buffer, label: string, remainingTotal: number): void {
  if (bytes.byteLength === 0) {
    throw new SequenceFrameError(`triangle sequence: ${label} is empty`);
  }
  if (bytes.byteLength > HOSTED_SEQUENCE_FRAME_MAX_BYTES) {
    throw new SequenceFrameError(
      `triangle sequence: ${label} exceeds ${HOSTED_SEQUENCE_FRAME_MAX_BYTES} byte per-frame limit`
    );
  }
  if (bytes.byteLength > remainingTotal) {
    throw new SequenceFrameError(
      `triangle sequence: frames exceed ${HOSTED_SEQUENCE_TOTAL_MAX_BYTES} byte total limit`
    );
  }
}

/**
 * Resolve hosted MCP `frames` inputs (base64 / data URI / https URL) into PNG source buffers.
 * Enforces the hosted frame count, per-frame, and total decoded-byte caps.
 * When `signal` is aborted (client disconnect / cancellation), stops before the next frame.
 */
export async function resolveSequenceFrames(
  frames: string[],
  options: { signal?: AbortSignal } = {}
): Promise<SequenceSourceFrame[]> {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new SequenceFrameError('triangle sequence: pass at least one frame');
  }
  if (frames.length > HOSTED_SEQUENCE_FRAME_CAP) {
    throw new SequenceFrameError(
      `triangle sequence: at most ${HOSTED_SEQUENCE_FRAME_CAP} frames per hosted call`
    );
  }

  const resolved: SequenceSourceFrame[] = [];
  let remainingTotal = HOSTED_SEQUENCE_TOTAL_MAX_BYTES;

  for (const [index, raw] of frames.entries()) {
    throwIfAborted(options.signal);
    const label = `frame ${index}`;
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      throw new SequenceFrameError(`triangle sequence: ${label} must be a non-empty string`);
    }
    const value = raw.trim();
    let original: Buffer;
    if (/^https:\/\//i.test(value)) {
      try {
        original = await safeHttpsFetch(value, {
          maxBytes: Math.min(HOSTED_SEQUENCE_FRAME_MAX_BYTES, remainingTotal),
          label,
          signal: options.signal
        });
      } catch (error) {
        if (error instanceof SafeFetchError) throw new SequenceFrameError(error.message);
        throw error;
      }
    } else if (/^http:\/\//i.test(value)) {
      throw new SequenceFrameError('triangle sequence: frame URLs must use https');
    } else {
      original = decodeBase64Payload(value, label);
    }

    assertFrameSize(original, label, remainingTotal);
    remainingTotal -= original.byteLength;

    const sourceFrameHash = createHash('sha256').update(original).digest('hex');
    resolved.push({
      bytes: normalizeSourceFrameBytes(original, label),
      sourceFrameHash,
      label
    });
  }

  return resolved;
}
