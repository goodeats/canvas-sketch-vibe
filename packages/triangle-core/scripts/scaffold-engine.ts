/**
 * Copy the previous frozen engine minor into a new SemVer and register it.
 *
 * Follows `.cursor/skills/versioning/SKILL.md`: new files are copies (never
 * DRY'd into live modules), stamps live only in the new files, and registries
 * get literal keys. Feature work and goldens stay on the feature ticket.
 *
 * Usage:
 *   npm run scaffold:engine -- 2.7.0
 *   npm run scaffold:engine -- 2.7.0 --from 2.6.0 --no-releases
 *   npm run scaffold:engine -- 2.7.0 --dry-run
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type EngineReleaseInfo, formatEngineReleaseLead } from '../src/engine-info.js';

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

const LIVE_IMPORT_MARKERS = [
  '../random.js',
  '../render/',
  "from '../version.js'",
  'from "../version.js"'
] as const;

const DEFAULT_PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export type ScaffoldEngineOptions = {
  /** Target SemVer to create (e.g. `2.7.0`). */
  to: string;
  /** Source SemVer to copy. Defaults to current `ENGINE_VERSION` in version.ts. */
  from?: string;
  /** `packages/triangle-core` root. */
  packageRoot?: string;
  /** Repo root (for `docs/web/releases.md`). Defaults to two levels above packageRoot. */
  repoRoot?: string;
  /** Stub a newest-first row in releases.md (default true). */
  releases?: boolean;
  /** Plan writes without touching the filesystem. */
  dryRun?: boolean;
};

export type PlannedWrite = {
  path: string;
  content: string;
  kind: 'engine' | 'registry' | 'releases';
};

export type ScaffoldEngineResult = {
  from: string;
  to: string;
  copiedFiles: string[];
  writes: PlannedWrite[];
  reminders: string[];
  dryRun: boolean;
};

export class ScaffoldEngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScaffoldEngineError';
  }
}

export function parseSemVer(version: string): { major: number; minor: number; patch: number } {
  const match = SEMVER_RE.exec(version);
  if (!match) {
    throw new ScaffoldEngineError(
      `Invalid SemVer '${version}'. Expected MAJOR.MINOR.PATCH with digits only (e.g. 2.7.0).`
    );
  }
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

export function toSlug(version: string): string {
  const { major, minor, patch } = parseSemVer(version);
  return `${major}-${minor}-${patch}`;
}

/** Identifier fragment used in `ENGINE_V2_6_0`, `generateV2_6_0`, `evaluateFieldV2_6_0`, etc. */
export function toIdent(version: string): string {
  const { major, minor, patch } = parseSemVer(version);
  return `V${major}_${minor}_${patch}`;
}

/** Rewrite only the from-version stamps into the to-version (idents, slugs, SemVer strings). */
export function rewriteVersionStamps(content: string, from: string, to: string): string {
  parseSemVer(from);
  parseSemVer(to);
  return content
    .replaceAll(toIdent(from), toIdent(to))
    .replaceAll(toSlug(from), toSlug(to))
    .replaceAll(from, to);
}

function readText(path: string): string {
  return readFileSync(path, 'utf8');
}

function resolveFromVersion(packageRoot: string, explicit?: string): string {
  if (explicit) {
    parseSemVer(explicit);
    return explicit;
  }
  const versionPath = join(packageRoot, 'src', 'version.ts');
  const source = readText(versionPath);
  const match = /export const ENGINE_VERSION = '(\d+\.\d+\.\d+)'/.exec(source);
  const version = match?.[1];
  if (!version) {
    throw new ScaffoldEngineError(`Could not read ENGINE_VERSION from ${versionPath}`);
  }
  return version;
}

function listFrozenFilesForVersion(enginesDir: string, version: string): string[] {
  const slug = toSlug(version);
  return readdirSync(enginesDir)
    .filter((name) => name === `v${slug}.ts` || name.endsWith(`-v${slug}.ts`))
    .sort();
}

function assertRequiredFiles(files: string[], version: string): void {
  const slug = toSlug(version);
  for (const required of [`v${slug}.ts`, `rng-v${slug}.ts`, `svg-v${slug}.ts`]) {
    if (!files.includes(required)) {
      throw new ScaffoldEngineError(`Source engine ${version} is missing required frozen file ${required}`);
    }
  }
}

function assertNoLiveImports(content: string, label: string): void {
  for (const marker of LIVE_IMPORT_MARKERS) {
    if (content.includes(marker)) {
      throw new ScaffoldEngineError(
        `${label} would import live module marker '${marker}'. Frozen engines must copy rng/svg helpers, never re-export live random.ts / src/render/ / ENGINE_VERSION.`
      );
    }
  }
}

function insertAfterLineContaining(source: string, needle: string, insertion: string): string {
  const lines = source.split('\n');
  const index = lines.findIndex((line) => line.includes(needle));
  if (index < 0) {
    throw new ScaffoldEngineError(`Could not find line containing ${JSON.stringify(needle)}`);
  }
  lines.splice(index + 1, 0, insertion);
  return lines.join('\n');
}

function registerInEnginesTs(source: string, from: string, to: string): string {
  const fromSlug = toSlug(from);
  const toSlugName = toSlug(to);
  const fromIdent = toIdent(from);
  const toIdentName = toIdent(to);

  let next = source;
  next = insertAfterLineContaining(
    next,
    `from './engines/svg-v${fromSlug}.js'`,
    `import { renderSvg${toIdentName} } from './engines/svg-v${toSlugName}.js';`
  );
  next = insertAfterLineContaining(
    next,
    `from './engines/v${fromSlug}.js'`,
    `import { generate${toIdentName} } from './engines/v${toSlugName}.js';`
  );

  // Ensure the previous last map entry keeps a trailing comma, then append the new key.
  const engineKey = `'${from}': generate${fromIdent}`;
  const svgKey = `'${from}': renderSvg${fromIdent}`;
  next = next.replace(engineKey, `${engineKey},\n  '${to}': generate${toIdentName}`);
  next = next.replace(svgKey, `${svgKey},\n  '${to}': renderSvg${toIdentName}`);

  if (!next.includes(`'${to}': generate${toIdentName}`)) {
    throw new ScaffoldEngineError(`Failed to register generate key for ${to} in engines.ts`);
  }
  if (!next.includes(`'${to}': renderSvg${toIdentName}`)) {
    throw new ScaffoldEngineError(`Failed to register svg key for ${to} in engines.ts`);
  }
  return next;
}

function registerInEngineInfo(source: string, from: string, release: EngineReleaseInfo): string {
  if (!source.includes(`version: '${from}'`)) {
    throw new ScaffoldEngineError(`engine-info.ts does not list source version ${from}`);
  }
  if (source.includes(`version: '${release.version}'`)) {
    throw new ScaffoldEngineError(`engine-info.ts already lists ${release.version}`);
  }
  const end = /\n\] as const satisfies readonly EngineReleaseInfo\[\];/;
  if (!end.test(source)) throw new ScaffoldEngineError('engine-info.ts is missing the release catalog');
  const entry = [
    '  {',
    `    version: '${release.version}',`,
    `    title: '${release.title}',`,
    `    summary: '${release.summary}',`,
    `    date: '${release.date}',`,
    '    gates: []',
    '  }'
  ].join('\n');
  return source.replace(end, (closing) => `,\n${entry}${closing}`);
}

function updateVersionTs(source: string, to: string): string {
  if (!/export const ENGINE_VERSION = '\d+\.\d+\.\d+'/.test(source)) {
    throw new ScaffoldEngineError('version.ts is missing ENGINE_VERSION assignment');
  }
  return source.replace(
    /export const ENGINE_VERSION = '\d+\.\d+\.\d+'/,
    `export const ENGINE_VERSION = '${to}'`
  );
}

function updateCurrentEngine(source: string, to: string): string {
  // Target the "Current engine:" line by name. Replacing the first bold SemVer
  // would rewrite a historical production-release note instead.
  const pattern = /(Current engine:\s*\*\*)\d+\.\d+\.\d+(\*\*)/;
  if (!pattern.test(source)) {
    throw new ScaffoldEngineError('releases.md is missing the "Current engine: **x.y.z**" line');
  }
  return source.replace(pattern, `$1${to}$2`);
}

function stubReleasesDoc(source: string, release: EngineReleaseInfo): string {
  if (source.includes(`\n### ${release.version}\n`)) {
    throw new ScaffoldEngineError(`releases.md already has a heading for ${release.version}`);
  }
  const marker = 'Newest first. Filenames in the repo use kebab SemVer';
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) {
    throw new ScaffoldEngineError('releases.md is missing the Engine and library "Newest first" marker');
  }
  const afterMarkerNewline = source.indexOf('\n\n', markerIndex);
  if (afterMarkerNewline < 0) {
    throw new ScaffoldEngineError('releases.md marker line is malformed');
  }
  const stub = `\n${formatEngineReleaseLead(release)}\n`;
  const next = `${source.slice(0, afterMarkerNewline + 1)}${stub}${source.slice(afterMarkerNewline + 1)}`;
  return updateCurrentEngine(next, release.version);
}

function planEngineCopies(input: { enginesDir: string; from: string; to: string }): PlannedWrite[] {
  const { enginesDir, from, to } = input;
  const fromFiles = listFrozenFilesForVersion(enginesDir, from);
  assertRequiredFiles(fromFiles, from);

  const toSlugName = toSlug(to);
  const existingTo = listFrozenFilesForVersion(enginesDir, to);
  if (existingTo.length > 0) {
    throw new ScaffoldEngineError(
      `Refusing to overwrite existing engine ${to} files: ${existingTo.join(', ')}`
    );
  }

  const writes: PlannedWrite[] = [];
  for (const fromName of fromFiles) {
    const toName =
      fromName === `v${toSlug(from)}.ts`
        ? `v${toSlugName}.ts`
        : fromName.replace(`-v${toSlug(from)}.ts`, `-v${toSlugName}.ts`);
    const fromPath = join(enginesDir, fromName);
    const content = rewriteVersionStamps(readText(fromPath), from, to);
    assertNoLiveImports(content, toName);
    writes.push({
      path: join(enginesDir, toName),
      content,
      kind: 'engine'
    });
  }
  return writes;
}

export function scaffoldEngine(options: ScaffoldEngineOptions): ScaffoldEngineResult {
  const to = options.to.trim();
  parseSemVer(to);

  const packageRoot = options.packageRoot ?? DEFAULT_PACKAGE_ROOT;
  const repoRoot = options.repoRoot ?? join(packageRoot, '..', '..');
  const from = resolveFromVersion(packageRoot, options.from?.trim());
  if (from === to) {
    throw new ScaffoldEngineError(`from and to are the same version (${to})`);
  }

  const enginesDir = join(packageRoot, 'src', 'engines');
  if (!existsSync(enginesDir)) {
    throw new ScaffoldEngineError(`Missing engines directory: ${enginesDir}`);
  }

  const engineWrites = planEngineCopies({ enginesDir, from, to });
  const copiedFiles = engineWrites.map((write) => relative(enginesDir, write.path)).sort();

  const enginesTsPath = join(packageRoot, 'src', 'engines.ts');
  const engineInfoPath = join(packageRoot, 'src', 'engine-info.ts');
  const versionPath = join(packageRoot, 'src', 'version.ts');
  const releasesPath = join(repoRoot, 'docs', 'web', 'releases.md');
  const release: EngineReleaseInfo = {
    version: to,
    title: 'TODO',
    summary: 'Describe this engine release before merging.',
    date: new Date().toISOString().slice(0, 10),
    gates: []
  };

  const writes: PlannedWrite[] = [
    ...engineWrites,
    {
      path: enginesTsPath,
      content: registerInEnginesTs(readText(enginesTsPath), from, to),
      kind: 'registry'
    },
    {
      path: engineInfoPath,
      content: registerInEngineInfo(readText(engineInfoPath), from, release),
      kind: 'registry'
    },
    {
      path: versionPath,
      content: updateVersionTs(readText(versionPath), to),
      kind: 'registry'
    }
  ];

  const wantReleases = options.releases !== false;
  if (wantReleases) {
    if (!existsSync(releasesPath)) {
      throw new ScaffoldEngineError(`Missing releases doc: ${releasesPath}`);
    }
    writes.push({
      path: releasesPath,
      content: stubReleasesDoc(readText(releasesPath), release),
      kind: 'releases'
    });
  }

  const reminders = [
    `Add fixtures/goldens for ${to} on the feature ticket (not this scaffold).`,
    `Record provenance under fixtures/engines/${to}/ and fixtures/engine-compat/${to}/ when the feature lands.`,
    'Edit the new frozen files for the feature; do not touch older engine files.',
    'Complete the title, summary, UTC landing date, and gate ids in src/engine-info.ts.',
    wantReleases
      ? `Mirror the completed metadata under ### ${to} in docs/web/releases.md and run npm run sync:doc-markdown.`
      : 'Add a newest-first Engine and library row in docs/web/releases.md before merge.'
  ];

  if (!options.dryRun) {
    for (const write of writes) {
      mkdirSync(dirname(write.path), { recursive: true });
      writeFileSync(write.path, write.content);
    }
  }

  return {
    from,
    to,
    copiedFiles,
    writes,
    reminders,
    dryRun: Boolean(options.dryRun)
  };
}

function printResult(result: ScaffoldEngineResult, packageRoot: string, repoRoot: string): void {
  const rootLabel = (path: string) => {
    if (path.startsWith(packageRoot)) return relative(packageRoot, path);
    if (path.startsWith(repoRoot)) return relative(repoRoot, path);
    return path;
  };

  console.log(
    `${result.dryRun ? 'Dry-run: would scaffold' : 'Scaffolded'} engine ${result.to} from ${result.from}`
  );
  console.log('Copied frozen files:');
  for (const name of result.copiedFiles) console.log(`  - src/engines/${name}`);
  console.log('Registry / docs writes:');
  for (const write of result.writes.filter((item) => item.kind !== 'engine')) {
    console.log(`  - ${rootLabel(write.path)}`);
  }
  console.log('Reminders:');
  for (const reminder of result.reminders) console.log(`  • ${reminder}`);
}

function requireArgValue(flag: string, value: string | undefined): string {
  if (!value || value.startsWith('-')) {
    throw new ScaffoldEngineError(`Missing value for ${flag}`);
  }
  return value;
}

function parseArgs(argv: string[]): ScaffoldEngineOptions {
  const options: ScaffoldEngineOptions = { to: '' };
  const positionals: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    if (arg === '--from') {
      options.from = requireArgValue(arg, argv[++index]);
      continue;
    }
    if (arg === '--package-root') {
      options.packageRoot = requireArgValue(arg, argv[++index]);
      continue;
    }
    if (arg === '--repo-root') {
      options.repoRoot = requireArgValue(arg, argv[++index]);
      continue;
    }
    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }
    if (arg === '--no-releases') {
      options.releases = false;
      continue;
    }
    if (arg === '--releases') {
      options.releases = true;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new ScaffoldEngineError(`Unknown flag: ${arg}`);
    }
    positionals.push(arg);
  }

  const to = positionals[0];
  if (positionals.length !== 1 || !to) {
    throw new ScaffoldEngineError(
      'Usage: scaffold-engine <to-semver> [--from <semver>] [--dry-run] [--no-releases]'
    );
  }
  options.to = to;
  return options;
}

function isMain(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return fileURLToPath(import.meta.url) === entry;
}

if (isMain()) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const packageRoot = options.packageRoot ?? DEFAULT_PACKAGE_ROOT;
    const repoRoot = options.repoRoot ?? join(packageRoot, '..', '..');
    const result = scaffoldEngine(options);
    printResult(result, packageRoot, repoRoot);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`scaffold-engine: ${message}`);
    process.exitCode = 1;
  }
}
