import { MAX_PNG_EDGE } from '@/lib/browser-png-data-uri';
import { pngFileError } from './lab-draft';

export async function readLabPng(file: File): Promise<string> {
  const rejection = pngFileError(file);
  if (rejection) throw new Error(rejection);

  const header = new DataView(await file.slice(0, 29).arrayBuffer());
  // The PNG signature is followed by the 13-byte IHDR chunk.
  if (
    header.byteLength < 29 ||
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a ||
    header.getUint32(8) !== 13 ||
    header.getUint32(12) !== 0x49484452
  ) {
    throw new Error('Could not read the PNG header.');
  }
  const width = header.getUint32(16);
  const height = header.getUint32(20);
  if (width === 0 || height === 0 || width > MAX_PNG_EDGE || height > MAX_PNG_EDGE) {
    throw new Error(`PNG must be at most ${MAX_PNG_EDGE}×${MAX_PNG_EDGE} pixels.`);
  }
  if (header.getUint8(28) !== 0) throw new Error('Choose a non-interlaced PNG.');

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = reader.result;
      const comma = typeof value === 'string' ? value.indexOf(',') : -1;
      if (typeof value !== 'string' || comma < 0) {
        reject(new Error('Could not read that PNG.'));
        return;
      }
      resolve(`data:image/png;base64,${value.slice(comma + 1)}`);
    };
    reader.onerror = () => reject(new Error('Could not read that PNG.'));
    reader.readAsDataURL(file);
  });
}
