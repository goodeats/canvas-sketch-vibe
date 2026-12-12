import type { Command } from 'commander';
import { encodeSequence } from '../sequence/encode.js';
import { loopHoursArg, loopRepeatsArg, positiveFps, print } from './helpers.js';

export function registerEncodeCommand(program: Command): void {
  program
    .command('encode')
    .description(
      'encode a triangle sequence directory (frame-NNNN.png + sequence.json) to GIF, MP4, and/or a YouTube-ready MP4. Does not use the database or re-render frames.'
    )
    .argument('<sequence-dir>', 'directory written by triangle sequence or triangle loop')
    .option('--gif', 'write sequence.gif (pure JS; no ffmpeg)')
    .option('--mp4', 'write sequence.mp4 (requires ffmpeg on PATH)')
    .option(
      '--youtube',
      'write sequence-youtube.mp4: H.264 High 5.1, BT.709, closed GOP tuned for 4K uploads (requires ffmpeg with libx264)'
    )
    .option(
      '--loop-hours <h>',
      'expand the YouTube MP4 to at least this many hours by stream-copying (0 < h <= 12; implies --youtube)',
      loopHoursArg
    )
    .option(
      '--loop-repeats <n>',
      'expand the YouTube MP4 by this many stream-copied repeats (1..100000; implies --youtube)',
      loopRepeatsArg
    )
    .option('--silent-audio', 'add a silent AAC-LC stereo 48 kHz track to the YouTube MP4 (off by default)')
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
          youtube?: boolean;
          loopHours?: number;
          loopRepeats?: number;
          silentAudio?: boolean;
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
          youtube: options.youtube,
          loopHours: options.loopHours,
          loopRepeats: options.loopRepeats,
          silentAudio: options.silentAudio,
          dither: options.dither,
          pingPong: options.pingPong,
          fps: options.fps,
          outDir: options.out
        });
        for (const warning of result.warnings ?? []) console.error(warning);
        print(result);
      }
    );
}
