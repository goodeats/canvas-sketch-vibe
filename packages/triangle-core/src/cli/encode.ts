import type { Command } from 'commander';
import { encodeSequence } from '../sequence/encode.js';
import { positiveFps, print } from './helpers.js';

export function registerEncodeCommand(program: Command): void {
  program
    .command('encode')
    .description(
      'encode a triangle sequence directory (frame-NNNN.png + sequence.json) to GIF and/or MP4. Does not use the database or re-render frames.'
    )
    .argument('<sequence-dir>', 'directory written by triangle sequence')
    .option('--gif', 'write sequence.gif (pure JS; no ffmpeg)')
    .option('--mp4', 'write sequence.mp4 (requires ffmpeg on PATH)')
    .option('--dither', 'Floyd–Steinberg dither when building the GIF palette (off by default)')
    .option('--ping-pong', 'play frames forward then backward (endpoints not repeated) for a seamless loop')
    .option(
      '--fps <fps>',
      'override sequence.json fps for encoder timing only; does not rewrite the manifest',
      positiveFps
    )
    .option('-o, --out <dir>', 'output directory (default: the sequence directory)')
    .action(
      (
        sequenceDir: string,
        options: {
          gif?: boolean;
          mp4?: boolean;
          dither?: boolean;
          pingPong?: boolean;
          fps?: number;
          out?: string;
        }
      ) => {
        const result = encodeSequence({
          sequenceDir,
          gif: options.gif,
          mp4: options.mp4,
          dither: options.dither,
          pingPong: options.pingPong,
          fps: options.fps,
          outDir: options.out
        });
        print(result);
      }
    );
}
