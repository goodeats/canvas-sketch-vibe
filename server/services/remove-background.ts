import { InferenceSession, Tensor } from 'onnxruntime-node';
import { PNG } from 'pngjs';
import sharp from 'sharp';
import { ensureU2netpModel, U2NETP_INPUT_SIZE, U2NETP_MODEL_SHA256 } from './u2netp-model.js';

/** ImageNet mean/std used by rembg / U²-Net training. */
const MEAN = [0.485, 0.456, 0.406] as const;
const STD = [0.229, 0.224, 0.225] as const;

let sessionPromise: Promise<InferenceSession> | undefined;
let sessionPath: string | undefined;

export type RemoveBackgroundOptions = {
  /** Override model path (tests). */
  modelPath?: string;
  /** Injected session factory (tests). */
  createSession?: (modelPath: string) => Promise<InferenceSession>;
};

/**
 * Lazy singleton InferenceSession. One thread, no CPU memory arena — keeps peak RSS
 * closer to Pat's PAT-130 U²-NetP benchmarks on the shared Fly VM.
 */
export async function getU2netpSession(options: RemoveBackgroundOptions = {}): Promise<InferenceSession> {
  const modelPath = options.modelPath ?? (await ensureU2netpModel());
  if (sessionPromise && sessionPath === modelPath && !options.createSession) {
    return sessionPromise;
  }
  sessionPath = modelPath;
  sessionPromise = (options.createSession ?? defaultCreateSession)(modelPath);
  return sessionPromise;
}

async function defaultCreateSession(modelPath: string): Promise<InferenceSession> {
  return InferenceSession.create(modelPath, {
    executionProviders: ['cpu'],
    intraOpNumThreads: 1,
    interOpNumThreads: 1,
    enableCpuMemArena: false,
    enableMemPattern: false
  });
}

/** Reset the cached session (tests). */
export function resetU2netpSession(): void {
  sessionPromise = undefined;
  sessionPath = undefined;
}

/**
 * Cut the subject out of a PNG: U²-NetP saliency → alpha. RGB is unchanged;
 * background pixels become transparent so pixel fill / placement can skip them.
 * Post-process matches rembg's simple session: min–max normalize the first
 * output tensor (already roughly 0–1; no extra sigmoid).
 */
export async function removeBackgroundFromPng(
  pngBytes: Buffer,
  options: RemoveBackgroundOptions = {}
): Promise<Buffer> {
  const session = await getU2netpSession(options);
  const image = sharp(pngBytes, { failOn: 'error' }).ensureAlpha();
  const { width = 0, height = 0 } = await image.metadata();
  if (width < 1 || height < 1) {
    throw new Error('removeBackground: PNG has an invalid size');
  }

  const resized = await image
    .clone()
    .resize(U2NETP_INPUT_SIZE, U2NETP_INPUT_SIZE, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data, info } = resized;
  if (info.width !== U2NETP_INPUT_SIZE || info.height !== U2NETP_INPUT_SIZE || info.channels < 3) {
    throw new Error('removeBackground: failed to prepare a 320×320 RGB tensor');
  }

  const float = new Float32Array(3 * U2NETP_INPUT_SIZE * U2NETP_INPUT_SIZE);
  const plane = U2NETP_INPUT_SIZE * U2NETP_INPUT_SIZE;
  for (let i = 0; i < plane; i++) {
    const r = data[i * info.channels]! / 255;
    const g = data[i * info.channels + 1]! / 255;
    const b = data[i * info.channels + 2]! / 255;
    float[i] = (r - MEAN[0]) / STD[0];
    float[plane + i] = (g - MEAN[1]) / STD[1];
    float[plane * 2 + i] = (b - MEAN[2]) / STD[2];
  }

  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  if (!inputName || !outputName) {
    throw new Error('removeBackground: u2netp session is missing input/output names');
  }

  const feeds: Record<string, Tensor> = {
    [inputName]: new Tensor('float32', float, [1, 3, U2NETP_INPUT_SIZE, U2NETP_INPUT_SIZE])
  };
  const results = await session.run(feeds);
  const output = results[outputName];
  if (!output || !(output.data instanceof Float32Array)) {
    throw new Error('removeBackground: unexpected u2netp output');
  }

  const maskSmall = Buffer.alloc(plane);
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < plane; i++) {
    const value = output.data[i]!;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const span = Math.max(max - min, 1e-6);
  for (let i = 0; i < plane; i++) {
    const normalized = (output.data[i]! - min) / span;
    maskSmall[i] = Math.max(0, Math.min(255, Math.round(normalized * 255)));
  }

  // sharp expands 1-channel raw → 3 on resize unless we force greyscale (`b-w`).
  const maskResized = await sharp(maskSmall, {
    raw: { width: U2NETP_INPUT_SIZE, height: U2NETP_INPUT_SIZE, channels: 1 }
  })
    .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (
    maskResized.info.channels !== 1 ||
    maskResized.info.width !== width ||
    maskResized.info.height !== height
  ) {
    throw new Error('removeBackground: failed to resize the alpha mask');
  }

  const rgba = PNG.sync.read(pngBytes);
  if (rgba.width !== width || rgba.height !== height) {
    throw new Error('removeBackground: PNG metadata and decode size disagree');
  }
  for (let i = 0; i < width * height; i++) {
    const alpha = maskResized.data[i] ?? 0;
    const base = i * 4;
    // Multiply existing alpha so already-transparent pixels stay transparent.
    rgba.data[base + 3] = Math.round(((rgba.data[base + 3] ?? 255) * alpha) / 255);
  }
  return PNG.sync.write(rgba, { colorType: 6 });
}

export const U2NETP_CHECKSUM = U2NETP_MODEL_SHA256;
