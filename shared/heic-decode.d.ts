declare module 'heic-decode' {
  export interface HeicDecodedImage {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  }

  export interface HeicDecodeInput {
    buffer: ArrayBuffer | Uint8Array | Buffer;
  }

  export default function decode(image: HeicDecodeInput): Promise<HeicDecodedImage>;

  export function all(image: HeicDecodeInput): Promise<HeicDecodedImage[]>;
}
