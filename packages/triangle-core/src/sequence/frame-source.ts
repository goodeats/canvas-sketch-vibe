import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

export const FFMPEG_MISSING_MESSAGE =
  'triangle sequence: ffmpeg is not on PATH. A directory of PNG frames works without ffmpeg. Install ffmpeg to read a video or GIF.';

const VIDEO_EXTENSIONS = new Set(['.avi', '.gif', '.m4v', '.mkv', '.mov', '.mp4', '.webm']);

const frameOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'variant' });

export interface FrameList {
  paths: string[];
  sourceFrameCount: number;
  truncated: boolean;
  input: 'png-directory' | 'video';
  cleanup: () => void;
}

export function listFrames(framesPath: string, options: { fps: number; maxFrames: number }): FrameList {
  if (!existsSync(framesPath)) {
    throw new Error(`triangle sequence: could not read ${framesPath}`);
  }
  const stat = statSync(framesPath);
  if (stat.isDirectory()) {
    const paths = pngFilesIn(framesPath);
    if (paths.length === 0) {
      throw new Error(`triangle sequence: ${framesPath} has no PNG frames`);
    }
    return {
      paths: paths.slice(0, options.maxFrames),
      sourceFrameCount: paths.length,
      truncated: paths.length > options.maxFrames,
      input: 'png-directory',
      cleanup: () => {}
    };
  }
  if (!stat.isFile()) {
    throw new Error(`triangle sequence: ${framesPath} is not a directory of PNG frames or a video/GIF file`);
  }
  const extension = extname(framesPath).toLowerCase();
  if (!VIDEO_EXTENSIONS.has(extension)) {
    const kinds = [...VIDEO_EXTENSIONS].join(', ');
    throw new Error(
      `triangle sequence: ${framesPath} is not a directory of PNG frames or a video/GIF (${kinds})`
    );
  }
  return extractVideoFrames(framesPath, options);
}

function pngFilesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.png'))
    .map((entry) => entry.name)
    .sort((a, b) => frameOrder.compare(a, b))
    .map((name) => join(dir, name));
}

function assertFfmpegOnPath(): void {
  const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (probe.error && (probe.error as NodeJS.ErrnoException).code === 'ENOENT') {
    throw new Error(FFMPEG_MISSING_MESSAGE);
  }
}

function extractVideoFrames(file: string, options: { fps: number; maxFrames: number }): FrameList {
  assertFfmpegOnPath();
  const dir = mkdtempSync(join(tmpdir(), 'triangle-sequence-'));
  const cleanup = () => rmSync(dir, { recursive: true, force: true });
  try {
    const result = spawnSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        file,
        '-vf',
        `fps=${options.fps}`,
        '-frames:v',
        String(options.maxFrames),
        '-start_number',
        '0',
        join(dir, 'frame-%04d.png')
      ],
      { encoding: 'utf8' }
    );
    if (result.error) {
      if ((result.error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(FFMPEG_MISSING_MESSAGE);
      throw new Error(`triangle sequence: ffmpeg failed (${result.error.message})`);
    }
    if (result.status !== 0) {
      const detail = result.stderr.trim() || `exit ${result.status}`;
      throw new Error(`triangle sequence: ffmpeg could not read frames (${detail})`);
    }
    const paths = pngFilesIn(dir);
    if (paths.length === 0) {
      throw new Error(`triangle sequence: ffmpeg produced no PNG frames from ${file}`);
    }
    return {
      paths,
      sourceFrameCount: paths.length,
      truncated: false,
      input: 'video',
      cleanup
    };
  } catch (error) {
    cleanup();
    throw error;
  }
}
