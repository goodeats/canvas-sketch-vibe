#!/usr/bin/env node
// Cheap PR gate for pulls into dev. Reads `git diff --name-status` (or a GitHub files
// payload) and refuses edits that the engine-PR reviews kept doing by hand:
//   - an existing frozen engine file other than the current ENGINE_VERSION
//     (vX-Y-Z.ts, rng-v*, svg-v*, color-v*, image-v*), unless the diff is only
//     additive `does not support` throws and/or the one-way PAT-118 PNG-decoder
//     import retarget from ../image/png-data-uri.js onto engines/png-v1-4-0.ts
//   - an existing golden or fixture (additions are fine)
// Infra paths (lockfile, Dockerfile, fly.toml / fly.staging.toml, .github/workflows,
// reference/) do not fail CI. They warn, and `--mode merge-gate` fails so auto-merge
// stays off until the PR has the `infra-reviewed` label. Dependabot lockfile-only
// PRs are exempt so the existing dependabot automerge path keeps working.
//
//   BASE_REF=origin/dev PR_LABELS=... PR_AUTHOR=... tsx scripts/pr-guard.ts
//   tsx scripts/pr-guard.ts --files-json files.json --mode merge-gate --version-file version.ts --review-pr pr.json --reviews pages.json

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ENGINE_FILE =
  /^packages\/triangle-core\/src\/engines\/(?:rng-|svg-|color-|image-)?v(\d+)-(\d+)-(\d+)\.ts$/;

const LOCKFILE_NAMES = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb'
]);

// A frozen-file diff may only add an early rejection. The throw is required; the
// surrounding if/case/braces are the lines those throws sit in. Rewriting an
// existing statement is not this exception (engine 1.6.0's line-width helper
// changed `return line.width`). Put the if before the old statement so the old
// line stays, and TypeScript narrows the union for the rest of the function.
const GUARD_LINE =
  /^(?:throw new Error\(`engine \$\{[A-Za-z0-9_]+\} does not support [^`]+`\);|if \([^{}]+\) \{|else if \([^{}]+\) \{|else \{|case '(?:\\.|[^'\\])+':|case "(?:\\.|[^"\\])+":|default:|\{|\})$/;

// PAT-118: freeze the shared PNG decoder by retargeting historical engines onto
// engines/png-v1-4-0.ts before the live module switches to a decoded-byte limit.
// PAT-165: the retarget is one-way. A frozen engine may drop the live import and
// add the frozen one, never the other way around.
const PNG_LIVE_IMPORT =
  /^import \{ decodePngDataUri(?:, type RgbaBuffer)? \} from '\.\.\/image\/png-data-uri\.js';$/;
const PNG_FROZEN_IMPORT = /^import \{ decodePngDataUri(?:, type RgbaBuffer)? \} from '\.\/png-v1-4-0\.js';$/;

export function engineVersionFromPath(filePath) {
  const match = ENGINE_FILE.exec(filePath);
  return match ? `${match[1]}.${match[2]}.${match[3]}` : null;
}

export function isGoldenOrFixturePath(filePath) {
  return (
    filePath.startsWith('packages/triangle-core/test/__goldens__/') ||
    filePath.startsWith('packages/triangle-core/fixtures/')
  );
}

export function isLockfilePath(filePath) {
  const name = filePath.slice(filePath.lastIndexOf('/') + 1);
  return LOCKFILE_NAMES.has(name);
}

export function isInfraPath(filePath) {
  if (isLockfilePath(filePath)) return true;
  if (filePath === 'Dockerfile' || filePath.endsWith('/Dockerfile')) return true;
  // fly.toml (prod) and fly.staging.toml share the same infra review gate.
  if (
    filePath === 'fly.toml' ||
    filePath.endsWith('/fly.toml') ||
    filePath === 'fly.staging.toml' ||
    filePath.endsWith('/fly.staging.toml')
  ) {
    return true;
  }
  if (filePath.startsWith('.github/workflows/')) return true;
  if (filePath === 'reference' || filePath.startsWith('reference/')) return true;
  return false;
}

export function readEngineVersion(source) {
  const match = /export const ENGINE_VERSION = '(\d+\.\d+\.\d+)'/.exec(source);
  return match ? match[1] : null;
}

export function normalizeStatus(status) {
  const value = String(status).toLowerCase();
  const words = {
    added: 'A',
    modified: 'M',
    removed: 'D',
    renamed: 'R',
    copied: 'C',
    changed: 'M',
    unchanged: 'U'
  };
  if (words[value]) return words[value];
  const letter = value[0]?.toUpperCase();
  if (letter === 'R') return 'R';
  if (letter === 'C') return 'C';
  if (letter === 'A' || letter === 'M' || letter === 'D' || letter === 'T' || letter === 'U') return letter;
  return '?';
}

export function parseNameStatus(text) {
  const files = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const status = normalizeStatus(parts[0]);
    if (status === 'R' || status === 'C') {
      files.push({ status, oldPath: parts[1], path: parts[2] });
    } else {
      files.push({ status, path: parts[1] });
    }
  }
  return files;
}

export function isAllowedFrozenDiff(diff) {
  let addedThrow = false;
  let removedLivePngImport = false;
  let addedFrozenPngImport = false;
  let changed = false;
  for (const line of diff.split('\n')) {
    if (
      line.startsWith('diff ') ||
      line.startsWith('index ') ||
      line.startsWith('---') ||
      line.startsWith('+++') ||
      line.startsWith('@@') ||
      line.startsWith('\\')
    ) {
      continue;
    }
    if (!line.startsWith('+') && !line.startsWith('-')) continue;
    const body = line.slice(1).trim();
    if (body === '') continue;
    changed = true;
    const added = line.startsWith('+');
    // A frozen engine must never import the live decoder again, even alongside
    // an allowed throw or a forward retarget (PAT-165).
    if (added && PNG_LIVE_IMPORT.test(body)) return false;
    if (!added && PNG_LIVE_IMPORT.test(body)) {
      removedLivePngImport = true;
      continue;
    }
    if (added && PNG_FROZEN_IMPORT.test(body)) {
      addedFrozenPngImport = true;
      continue;
    }
    if (!GUARD_LINE.test(body)) return false;
    if (added && body.includes('does not support')) addedThrow = true;
  }
  return changed && (addedThrow || (removedLivePngImport && addedFrozenPngImport));
}

const PROTECTED = 'protected (infrastructure, policy or sensitive path)';
const ROUTINE = 'routine (small file set, docs or tests only)';

// Advisory in CI. Never use a PR-controlled checkout to authorize a merge.
export function classifyReviewRisk(files, labels = '') {
  const paths = files.flatMap((file) => [file.path, file.oldPath].filter(Boolean));
  if (
    paths.some(
      (path) =>
        isInfraPath(path) ||
        /^(?:\.github\/|scripts\/|AGENTS\.md$)|(?:^|\/)(?:package\.json$|auth|security|secrets?|deploy|\.env)/i.test(
          path
        )
    )
  ) {
    return PROTECTED;
  }
  const tags = splitLabels(labels);
  if (tags.includes('local-experiment')) return 'hold (local experiment)';
  if (tags.includes('needs-review')) return 'independent (requested)';
  if (
    files.length &&
    files.length <= 3 &&
    files.every(
      (file) =>
        ['A', 'M'].includes(normalizeStatus(file.status)) &&
        !file.oldPath &&
        /^(?:README\.md|docs\/.+\.md|(?:packages|shared|src)\/.+\.test\.ts)$/.test(file.path)
    )
  ) {
    return ROUTINE;
  }
  return 'independent (application, complex or unknown change)';
}

// GitHub lists reviews in chronological order. A comment is not a new verdict.
export function reviewBlocker(pr, files, reviews, canWrite: (login: string) => boolean, reviewer = '') {
  const labels = pr.labels.map((label) => label.name.toLowerCase());
  if (pr.draft !== false || labels.includes('local-experiment') || labels.includes('self-heal'))
    return 'draft or builder/owner hold';
  if (
    !pr.user?.id ||
    !pr.user.login ||
    !reviewHead({ pull_request: pr }).match(/^[a-f0-9]{40}$/) ||
    !files.length ||
    files.length !== pr.changed_files ||
    files.some((file) => !file.path) ||
    new Set(files.map((file) => file.path)).size !== files.length
  )
    return 'incomplete PR or file list';
  const latest = new Map();
  for (const review of reviews) {
    if (review.state === 'COMMENTED' || review.state === 'PENDING') continue;
    if (
      !review.user?.id ||
      !review.user.login ||
      !['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(review.state)
    )
      return 'incomplete review data';
    latest.set(review.user.id, review);
  }
  const verdicts = [...latest.values()];
  if (verdicts.some((r) => r.state === 'CHANGES_REQUESTED')) return 'unresolved changes requested';
  const risk = classifyReviewRisk(files, labels);
  if (risk === ROUTINE) return null;
  if (risk === PROTECTED) return 'protected change requires Pat to merge manually';
  // Pin both fields from GitHub. Only the isolated reviewer may mint this App's tokens.
  const trustedApp = (user) =>
    user.type === 'Bot' &&
    Number.isSafeInteger(user.id) &&
    user.id > 0 &&
    /^[a-z0-9-]+\[bot\]$/.test(user.login) &&
    !['github-actions[bot]', 'dependabot[bot]'].includes(user.login) &&
    reviewer === `${user.id}:${user.login}`;
  const approved = verdicts.some(
    (r) =>
      r.state === 'APPROVED' &&
      r.commit_id === pr.head.sha &&
      r.user.id !== pr.user.id &&
      r.user.login.toLowerCase() !== pr.user.login.toLowerCase() &&
      (trustedApp(r.user) || (r.user.type === 'User' && canWrite(r.user.login)))
  );
  return approved
    ? null
    : 'needs approval on this head from the configured reviewer App or an independent writer';
}

export function reviewHead(event) {
  const sha = event?.pull_request?.head?.sha;
  return typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha) ? sha : 'unknown';
}

function splitLabels(labels) {
  if (Array.isArray(labels)) return labels;
  return String(labels ?? '')
    .split(',')
    .map((label) => label.trim())
    .filter(Boolean);
}

/**
 * @param {{
 *   files: { status: string, path: string, oldPath?: string, patch?: string | null }[],
 *   engineVersion: string,
 *   labels?: string[] | string,
 *   author?: string,
 *   mode?: 'ci' | 'merge-gate'
 * }} input
 */
export function evaluatePrGuard(input) {
  const errors = [];
  const warnings = [];
  const labels = splitLabels(input.labels);
  const mode = input.mode ?? 'ci';
  const engineVersion = input.engineVersion;
  const infraPaths = new Set();

  const noteInfra = (filePath) => {
    if (filePath && isInfraPath(filePath)) infraPaths.add(filePath);
  };

  for (const file of input.files) {
    const status = normalizeStatus(file.status);
    if (status === 'U') continue;
    if (status === '?') {
      errors.push(`unrecognized diff status ${file.status} for ${file.path}`);
      continue;
    }

    if (status === 'A' || status === 'C') {
      noteInfra(file.path);
      continue;
    }

    if (status === 'D') {
      noteInfra(file.path);
      const version = engineVersionFromPath(file.path);
      if (version && version !== engineVersion) {
        errors.push(
          `${file.path} is frozen engine ${version} and was deleted. Frozen engines stay in the tree.`
        );
      }
      if (isGoldenOrFixturePath(file.path)) {
        errors.push(`${file.path} is an existing golden or fixture and was deleted. Add a new file instead.`);
      }
      continue;
    }

    if (status === 'R') {
      noteInfra(file.path);
      noteInfra(file.oldPath);
      const oldVersion = engineVersionFromPath(file.oldPath ?? '');
      const newVersion = engineVersionFromPath(file.path);
      const oldFrozen = oldVersion && oldVersion !== engineVersion;
      const newFrozen = newVersion && newVersion !== engineVersion && oldVersion !== engineVersion;
      if (oldFrozen || newFrozen) {
        errors.push(
          `rename ${file.oldPath} -> ${file.path} touches a frozen engine other than ${engineVersion}.`
        );
      }
      for (const filePath of [file.oldPath, file.path]) {
        if (filePath && isGoldenOrFixturePath(filePath)) {
          errors.push(
            `${filePath} is an existing golden or fixture and was renamed. Add a new file instead.`
          );
        }
      }
      continue;
    }

    noteInfra(file.path);
    if (isGoldenOrFixturePath(file.path)) {
      errors.push(`${file.path} is an existing golden or fixture and was modified. Add a new file instead.`);
    }
    const version = engineVersionFromPath(file.path);
    if (!version || version === engineVersion) continue;
    if (file.patch == null) {
      errors.push(`${file.path} is frozen engine ${version} and its diff was not available.`);
      continue;
    }
    if (!isAllowedFrozenDiff(file.patch)) {
      errors.push(
        `${file.path} is frozen engine ${version}. The only edits allowed there are an additive "does not support" throw or the one-way PNG decoder import retarget to ./png-v1-4-0.js. New behavior goes in engine ${engineVersion}.`
      );
    }
  }

  const infra = [...infraPaths];
  const lockOnly = infra.length > 0 && infra.every((filePath) => isLockfilePath(filePath));
  const dependabotLockfile = input.author === 'dependabot[bot]' && lockOnly;
  if (infra.length > 0 && !dependabotLockfile && !labels.includes('infra-reviewed')) {
    for (const filePath of infra) {
      warnings.push(
        `${filePath} changes infra (lockfile, Dockerfile, fly.toml, workflows, or reference). Auto-merge stays off until the PR has infra-reviewed.`
      );
    }
  }

  if (mode === 'merge-gate') {
    errors.push(...warnings);
    warnings.length = 0;
  }

  return { ok: errors.length === 0, errors, warnings };
}

function filesFromGit(baseRef) {
  const text = execFileSync('git', ['diff', '--name-status', '--find-renames', `${baseRef}...HEAD`], {
    encoding: 'utf8'
  });
  const files = parseNameStatus(text);
  for (const file of files) {
    if (file.status !== 'M' && file.status !== 'T') continue;
    if (!engineVersionFromPath(file.path)) continue;
    file.patch = execFileSync('git', ['diff', '-U0', `${baseRef}...HEAD`, '--', file.path], {
      encoding: 'utf8'
    });
  }
  return files;
}

function filesFromApi(list) {
  if (!Array.isArray(list)) throw new Error('--files-json must be an array');
  return list.map((file) => ({
    status: file.status,
    path: file.filename,
    oldPath: file.previous_filename || undefined,
    patch: file.patch
  }));
}

function parseArgs(argv: string[]) {
  const out: {
    reviewPr?: string;
    reviews?: string;
    filesJson?: string;
    mode?: string;
    labels?: string;
    author?: string;
    versionFile?: string;
  } = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--review-pr') out.reviewPr = argv[++index];
    else if (arg === '--reviews') out.reviews = argv[++index];
    else if (arg === '--files-json') out.filesJson = argv[++index];
    else if (arg === '--mode') out.mode = argv[++index];
    else if (arg === '--labels') out.labels = argv[++index];
    else if (arg === '--author') out.author = argv[++index];
    else if (arg === '--version-file') out.versionFile = argv[++index];
    else {
      console.error(`unknown argument ${arg}`);
      process.exit(2);
    }
  }
  if (out.mode && out.mode !== 'ci' && out.mode !== 'merge-gate') {
    console.error('mode must be ci or merge-gate');
    process.exit(2);
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const baseName = process.env.PR_BASE ?? '';
  if (!args.filesJson && baseName && baseName !== 'dev') {
    console.log(`pr-guard applies to pull requests into dev (this base is ${baseName})`);
    return;
  }

  const versionSource = readFileSync(args.versionFile ?? 'packages/triangle-core/src/version.ts', 'utf8');
  const engineVersion = readEngineVersion(versionSource);
  if (!engineVersion) {
    console.error('::error::ENGINE_VERSION missing from version.ts');
    process.exit(1);
  }

  const files = args.filesJson
    ? filesFromApi(JSON.parse(readFileSync(args.filesJson, 'utf8')))
    : filesFromGit(process.env.BASE_REF || 'origin/dev');
  const labels = args.labels ?? process.env.PR_LABELS ?? '';
  if (args.mode !== 'merge-gate') {
    let head = 'unknown';
    if (process.env.GITHUB_EVENT_PATH) {
      try {
        head = reviewHead(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')));
      } catch {
        // Missing event metadata must not affect the guard.
      }
    }
    console.log(
      `::notice title=Advisory review::${classifyReviewRisk(files, labels)} | head ${head} | ${files.length} files`
    );
  }
  const result = evaluatePrGuard({
    files,
    engineVersion,
    labels,
    author: args.author ?? process.env.PR_AUTHOR ?? '',
    mode: args.mode ?? 'ci'
  });
  for (const warning of result.warnings) console.error(`::warning::${warning}`);
  for (const error of result.errors) console.error(`::error::${error}`);
  if (!result.ok) process.exit(1);
  if (args.mode === 'merge-gate') {
    if (!args.reviewPr || !args.reviews || !process.env.GH_REPO)
      throw new Error('missing trusted review inputs');
    const pr = JSON.parse(readFileSync(args.reviewPr, 'utf8'));
    const pages = JSON.parse(readFileSync(args.reviews, 'utf8'));
    if (
      !process.env.HEAD_SHA ||
      pr.head.sha !== process.env.HEAD_SHA ||
      !Array.isArray(pages) ||
      !pages.length ||
      !pages.every(Array.isArray)
    )
      throw new Error('invalid review snapshot');
    const blocker = reviewBlocker(
      pr,
      files,
      pages.flat(),
      (login) => {
        const endpoint = `repos/${process.env.GH_REPO}/collaborators/${encodeURIComponent(login)}/permission`;
        const permission = JSON.parse(execFileSync('gh', ['api', endpoint], { encoding: 'utf8' })).permission;
        return ['admin', 'write', 'maintain'].includes(permission);
      },
      process.env.DEV_REVIEWER_BOT
    );
    if (blocker) {
      console.log(`::notice::Auto-merge held for ${pr.head.sha} — ${blocker}`);
      process.exit(1);
    }
  }
  console.log(`pr-guard passed (${engineVersion}, ${files.length} changed paths, mode ${args.mode ?? 'ci'})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
