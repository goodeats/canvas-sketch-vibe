/**
 * Export-time PNG text chunks. Pure Uint8Array helpers so the browser and Node agree.
 * Never mutates a stored roll PNG in the DB — callers post-process the response bytes only.
 */

import type { ExportMetadataPayload } from './export.js';

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let value = i;
    for (let j = 0; j < 8; j += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[i] = value >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u32(value: number): Uint8Array {
  return new Uint8Array([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]);
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function encodeChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type);
  const typeAndData = concat([typeBytes, data]);
  return concat([u32(data.length), typeAndData, u32(crc32(typeAndData))]);
}

function isAsciiShort(value: string): boolean {
  if (value.length > 200) return false;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code > 0x7e) return false;
  }
  return true;
}

function textChunk(keyword: string, text: string): Uint8Array {
  const encoder = new TextEncoder();
  if (isAsciiShort(text)) {
    return encodeChunk('tEXt', concat([encoder.encode(keyword), new Uint8Array([0]), encoder.encode(text)]));
  }
  // iTXt: keyword\0 compressionFlag compressionMethod language\0 translated\0 text
  return encodeChunk(
    'iTXt',
    concat([
      encoder.encode(keyword),
      new Uint8Array([0, 0, 0]),
      encoder.encode(''),
      new Uint8Array([0]),
      encoder.encode(''),
      new Uint8Array([0]),
      encoder.encode(text)
    ])
  );
}

function splitChunks(png: Uint8Array): Uint8Array[] {
  for (let i = 0; i < 8; i += 1) {
    if (png[i] !== PNG_SIGNATURE[i]) throw new Error('Not a PNG.');
  }
  const chunks: Uint8Array[] = [];
  let offset = 8;
  while (offset + 12 <= png.length) {
    const length =
      ((png[offset]! << 24) | (png[offset + 1]! << 16) | (png[offset + 2]! << 8) | png[offset + 3]!) >>> 0;
    const type = String.fromCharCode(png[offset + 4]!, png[offset + 5]!, png[offset + 6]!, png[offset + 7]!);
    const end = offset + 12 + length;
    if (end > png.length) throw new Error('Truncated PNG.');
    chunks.push(png.subarray(offset, end));
    offset = end;
    if (type === 'IEND') break;
  }
  return chunks;
}

/** Insert a traingles export payload as tEXt (ASCII-short) or iTXt before IEND. */
export function embedPngMetadata(png: Uint8Array, payload: ExportMetadataPayload): Uint8Array {
  const json = JSON.stringify(payload);
  const chunk = textChunk('traingles', json);
  const chunks = splitChunks(png);
  const out: Uint8Array[] = [PNG_SIGNATURE];
  for (const existing of chunks) {
    const type = String.fromCharCode(existing[4]!, existing[5]!, existing[6]!, existing[7]!);
    if (type === 'IEND') out.push(chunk);
    out.push(existing);
  }
  return concat(out);
}

export function pngHasTrainglesMetadata(png: Uint8Array): boolean {
  const chunks = splitChunks(png);
  const encoderKeyword = new TextEncoder().encode('traingles');
  for (const chunk of chunks) {
    const type = String.fromCharCode(chunk[4]!, chunk[5]!, chunk[6]!, chunk[7]!);
    if (type !== 'tEXt' && type !== 'iTXt') continue;
    const data = chunk.subarray(8, chunk.length - 4);
    let matches = data.length >= encoderKeyword.length;
    for (let i = 0; matches && i < encoderKeyword.length; i += 1) {
      if (data[i] !== encoderKeyword[i]) matches = false;
    }
    if (matches && data[encoderKeyword.length] === 0) return true;
  }
  return false;
}
