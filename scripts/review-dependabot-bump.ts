#!/usr/bin/env node
// Second-opinion gate for Dependabot PRs whose lockfile classifier flagged a
// breaking bump. Called by scripts/dependabot-automerge.sh only after every
// deterministic precondition passes. Fail closed: missing key, network error,
// timeout, malformed JSON, or any decision other than "merge" → hold.
//
//   node --experimental-strip-types scripts/review-dependabot-bump.ts \
//     --breaking-json classify.json \
//     --manifest path/to/package.json [--manifest ...] \
//     --repo-root . --pr 123 --head-sha abc [--dry-run]
//
// Prints `merge\t<reason>` or `hold\t<reason>` and exits 0. Exit 2 only when
// argv is unusable (so the shell can treat it as a real failure).

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';
export const DEEPSEEK_MODEL = 'deepseek-flash';
export const REVIEW_TIMEOUT_MS = 60_000;
export const MAX_REFERENCES_PER_PACKAGE = 20;
export const MAX_REFERENCE_FILES_WALKED = 4_000;
export const COMMENT_MARKER_PREFIX = '<!-- dependabot-deepseek-review:';

const SKIP_DIR_NAMES = new Set([
  '.git',
  'node_modules',
  'build',
  'dist',
  'coverage',
  'rolls',
  'data',
  '.turbo',
  'storybook-static',
  'test-results',
  'playwright-report'
]);

export type LockfileChange = { path: string; from?: string; to?: string };

export type ClassifyResult = {
  safe: boolean;
  changes: LockfileChange[];
  breaking: LockfileChange[];
};

export type PackageManifest = {
  path: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

export type AnnotatedBump = {
  path: string;
  name: string;
  from: string;
  to: string;
  direct: boolean;
  section: 'dependencies' | 'devDependencies' | null;
  manifests: string[];
};

export type PackageReference = {
  file: string;
  line: number;
  text: string;
};

export type ReviewDecision = {
  decision: 'merge' | 'hold';
  reason: string;
  source: 'model' | 'fail-closed';
};

export type GithubComment = {
  id?: number;
  body?: string;
};

export type ReviewGithubClient = {
  listIssueComments: (prNumber: number) => Promise<GithubComment[]>;
  createIssueComment: (prNumber: number, body: string) => Promise<void>;
};

export type AskDeepSeekOptions = {
  apiKey: string;
  prompt: { system: string; user: string };
  fetchFn?: typeof fetch;
  apiUrl?: string;
  model?: string;
  timeoutMs?: number;
};

export type RunDependabotBumpReviewInput = {
  classify: ClassifyResult;
  manifests: PackageManifest[];
  repoRoot: string;
  prNumber: number;
  headSha: string;
  apiKey?: string;
  dryRun?: boolean;
  checksConfirmed?: boolean;
  fetchFn?: typeof fetch;
  github?: ReviewGithubClient;
  findReferences?: (repoRoot: string, packageName: string) => PackageReference[];
};

export type RunDependabotBumpReviewResult = {
  decision: 'merge' | 'hold';
  reason: string;
  annotated: AnnotatedBump[];
  commentPosted: boolean;
  commentBody: string;
};

/** Lock path `node_modules/@scope/pkg` or `node_modules/pkg/...` → package name. */
export function packageNameFromLockPath(lockPath: string): string | null {
  if (!lockPath.startsWith('node_modules/')) return null;
  const parts = lockPath.slice('node_modules/'.length).split('/');
  if (parts[0]?.startsWith('@')) {
    if (!parts[1]) return null;
    return `${parts[0]}/${parts[1]}`;
  }
  return parts[0] || null;
}

export function loadPackageManifest(filePath: string, raw?: string): PackageManifest {
  const text = raw ?? readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(text) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  return {
    path: filePath,
    dependencies: parsed.dependencies,
    devDependencies: parsed.devDependencies
  };
}

export function annotateBreakingBumps(
  breaking: LockfileChange[],
  manifests: PackageManifest[]
): AnnotatedBump[] {
  return breaking.map((change) => {
    const name = packageNameFromLockPath(change.path) ?? change.path;
    let section: AnnotatedBump['section'] = null;
    const hitManifests: string[] = [];
    for (const manifest of manifests) {
      if (manifest.dependencies?.[name] != null) {
        if (section == null) section = 'dependencies';
        hitManifests.push(manifest.path);
      } else if (manifest.devDependencies?.[name] != null) {
        if (section == null) section = 'devDependencies';
        hitManifests.push(manifest.path);
      }
    }
    return {
      path: change.path,
      name,
      from: String(change.from ?? ''),
      to: String(change.to ?? ''),
      direct: hitManifests.length > 0,
      section,
      manifests: hitManifests
    };
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when a source line meaningfully references the package name. */
export function lineReferencesPackage(line: string, packageName: string): boolean {
  const escaped = escapeRegExp(packageName);
  const patterns = [
    new RegExp(`from\\s+['"]${escaped}(?:/[^'"]*)?['"]`),
    new RegExp(`import\\s*\\(\\s*['"]${escaped}(?:/[^'"]*)?['"]\\s*\\)`),
    new RegExp(`require\\s*\\(\\s*['"]${escaped}(?:/[^'"]*)?['"]\\s*\\)`),
    new RegExp(`['"]${escaped}['"]\\s*:`)
  ];
  return patterns.some((pattern) => pattern.test(line));
}

function walkSourceFiles(repoRoot: string, limit: number): string[] {
  const out: string[] = [];
  const stack = [repoRoot];
  while (stack.length > 0 && out.length < limit) {
    const dir = stack.pop();
    if (!dir) break;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (out.length >= limit) break;
      if (entry.name.startsWith('.') && entry.name !== '.github') {
        if (entry.isDirectory()) continue;
      }
      if (SKIP_DIR_NAMES.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
        continue;
      }
      if (!/\.(ts|tsx|js|jsx|mjs|cjs|json|md)$/.test(entry.name)) continue;
      try {
        if (!statSync(full).isFile()) continue;
      } catch {
        continue;
      }
      out.push(full);
    }
  }
  return out;
}

export function findPackageReferences(
  repoRoot: string,
  packageName: string,
  options: { maxReferences?: number; maxFiles?: number } = {}
): PackageReference[] {
  const maxReferences = options.maxReferences ?? MAX_REFERENCES_PER_PACKAGE;
  const maxFiles = options.maxFiles ?? MAX_REFERENCE_FILES_WALKED;
  const refs: PackageReference[] = [];
  for (const file of walkSourceFiles(repoRoot, maxFiles)) {
    if (refs.length >= maxReferences) break;
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (refs.length >= maxReferences) break;
      const line = lines[i] ?? '';
      if (!lineReferencesPackage(line, packageName)) continue;
      refs.push({
        file: relative(repoRoot, file).split('\\').join('/'),
        line: i + 1,
        text: line.trim().slice(0, 200)
      });
    }
  }
  return refs;
}

export function reviewCommentMarker(headSha: string): string {
  return `${COMMENT_MARKER_PREFIX}${headSha} -->`;
}

export function shouldPostReviewComment(comments: GithubComment[], headSha: string): boolean {
  const marker = reviewCommentMarker(headSha);
  return !comments.some((comment) => typeof comment.body === 'string' && comment.body.includes(marker));
}

export function formatReviewComment(input: {
  decision: 'merge' | 'hold';
  reason: string;
  annotated: AnnotatedBump[];
  headSha: string;
}): string {
  const lines = [
    reviewCommentMarker(input.headSha),
    `## Dependabot DeepSeek review: **${input.decision}**`,
    '',
    input.reason,
    '',
    'Flagged breaking bumps:'
  ];
  for (const bump of input.annotated) {
    const kind = bump.direct
      ? `direct ${bump.section ?? 'dependency'} in ${bump.manifests.join(', ')}`
      : 'transitive';
    lines.push(`- \`${bump.name}\` \`${bump.from}\` → \`${bump.to}\` (${kind})`);
  }
  lines.push('', `_head \`${input.headSha.slice(0, 12)}\`_`);
  return `${lines.join('\n')}\n`;
}

export function parseReviewDecision(content: string): ReviewDecision {
  const fail = (reason: string): ReviewDecision => ({
    decision: 'hold',
    reason,
    source: 'fail-closed'
  });
  if (typeof content !== 'string' || content.trim() === '') {
    return fail('DeepSeek returned an empty body; holding for the owner.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
      return fail('DeepSeek response was not JSON; holding for the owner.');
    }
    try {
      parsed = JSON.parse(content.slice(start, end + 1));
    } catch {
      return fail('DeepSeek response was not JSON; holding for the owner.');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('DeepSeek JSON was not an object; holding for the owner.');
  }
  const decision = (parsed as { decision?: unknown }).decision;
  const reasonRaw = (parsed as { reason?: unknown }).reason;
  const reason =
    typeof reasonRaw === 'string' && reasonRaw.trim() !== ''
      ? reasonRaw.trim().replace(/\s+/g, ' ')
      : 'DeepSeek did not provide a reason; holding for the owner.';
  if (decision === 'merge') {
    return { decision: 'merge', reason, source: 'model' };
  }
  if (decision === 'hold') {
    return { decision: 'hold', reason, source: 'model' };
  }
  return fail(`DeepSeek decision was ${JSON.stringify(decision)}; holding for the owner.`);
}

export function buildReviewPrompt(input: {
  annotated: AnnotatedBump[];
  references: Record<string, PackageReference[]>;
  headSha: string;
  checksConfirmed: boolean;
}): { system: string; user: string } {
  const system = [
    'You review npm Dependabot lockfile bumps for a TypeScript monorepo.',
    'Reply with JSON only (no markdown): {"decision":"merge"|"hold","reason":"<1-2 concise sentences>"}.',
    'Rubric:',
    '- merge: transitive 0.x or minor/major pulled by a compatible parent with green CI, or a',
    '  devDependencies / build / test tooling bump where verify+build and tests already passed',
    '  and no runtime surface is affected.',
    '- hold: direct runtime dependency major/breaking bump, API/config change unit tests may not',
    '  exercise, or anything ambiguous/suspicious.',
    'When unsure, choose hold.'
  ].join('\n');

  const bumpLines = input.annotated.map((bump) => {
    const kind = bump.direct
      ? `direct ${bump.section ?? 'dependency'} (${bump.manifests.join(', ')})`
      : 'transitive';
    return `- ${bump.name} ${bump.from} -> ${bump.to} [${kind}] lock:${bump.path}`;
  });

  const refLines: string[] = [];
  for (const bump of input.annotated) {
    if (!bump.direct) continue;
    const refs = input.references[bump.name] ?? [];
    if (refs.length === 0) {
      refLines.push(`- ${bump.name}: no import/require hits in the checked-out tree`);
      continue;
    }
    refLines.push(`- ${bump.name}:`);
    for (const ref of refs) {
      refLines.push(`  - ${ref.file}:${ref.line} ${ref.text}`);
    }
  }

  const user = [
    `Head SHA under review: ${input.headSha}`,
    `CI confirmation: ${
      input.checksConfirmed
        ? 'verify + build, unit tests (via verify), and pr-guard all passed on this exact SHA.'
        : 'CI confirmation missing; prefer hold.'
    }`,
    '',
    'Flagged breaking bumps:',
    ...bumpLines,
    '',
    'Direct-package references (bounded):',
    ...(refLines.length > 0 ? refLines : ['- none (all flagged bumps are transitive)']),
    '',
    'Return the JSON decision object now.'
  ].join('\n');

  return { system, user };
}

export async function askDeepSeekReview(options: AskDeepSeekOptions): Promise<ReviewDecision> {
  const fail = (reason: string): ReviewDecision => ({
    decision: 'hold',
    reason,
    source: 'fail-closed'
  });
  if (!options.apiKey) {
    return fail('DEEPSEEK_API_KEY is not set; holding for the owner.');
  }
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? REVIEW_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(options.apiUrl ?? DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        'Content-Type': 'application/json'
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: options.model ?? DEEPSEEK_MODEL,
        response_format: { type: 'json_object' },
        temperature: 0,
        max_tokens: 400,
        thinking: { type: 'disabled' },
        messages: [
          { role: 'system', content: options.prompt.system },
          { role: 'user', content: options.prompt.user }
        ]
      })
    });
    if (!response.ok) {
      return fail(`DeepSeek HTTP ${response.status}; holding for the owner.`);
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return fail('DeepSeek returned non-JSON HTTP body; holding for the owner.');
    }
    const content = (payload as { choices?: { message?: { content?: string } }[] })?.choices?.[0]?.message
      ?.content;
    return parseReviewDecision(typeof content === 'string' ? content : '');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof Error && error.name === 'AbortError') {
      return fail(`DeepSeek timed out after ${timeoutMs}ms; holding for the owner.`);
    }
    return fail(`DeepSeek request failed (${message}); holding for the owner.`);
  } finally {
    clearTimeout(timer);
  }
}

export async function runDependabotBumpReview(
  input: RunDependabotBumpReviewInput
): Promise<RunDependabotBumpReviewResult> {
  const { classify } = input;
  if (classify.breaking.length === 0 || classify.changes.length === 0) {
    const reason = 'Classifier reported no breaking version changes to review; holding for the owner.';
    return {
      decision: 'hold',
      reason,
      annotated: [],
      commentPosted: false,
      commentBody: formatReviewComment({
        decision: 'hold',
        reason,
        annotated: [],
        headSha: input.headSha
      })
    };
  }

  const annotated = annotateBreakingBumps(classify.breaking, input.manifests);
  const findRefs = input.findReferences ?? findPackageReferences;
  const references: Record<string, PackageReference[]> = {};
  for (const bump of annotated) {
    if (!bump.direct) continue;
    references[bump.name] = findRefs(input.repoRoot, bump.name);
  }

  const prompt = buildReviewPrompt({
    annotated,
    references,
    headSha: input.headSha,
    checksConfirmed: input.checksConfirmed !== false
  });

  const reviewed = await askDeepSeekReview({
    apiKey: input.apiKey ?? '',
    prompt,
    fetchFn: input.fetchFn
  });

  const commentBody = formatReviewComment({
    decision: reviewed.decision,
    reason: reviewed.reason,
    annotated,
    headSha: input.headSha
  });

  let commentPosted = false;
  if (!input.dryRun && input.github) {
    const existing = await input.github.listIssueComments(input.prNumber);
    if (shouldPostReviewComment(existing, input.headSha)) {
      await input.github.createIssueComment(input.prNumber, commentBody);
      commentPosted = true;
    }
  }

  return {
    decision: reviewed.decision,
    reason: reviewed.reason,
    annotated,
    commentPosted,
    commentBody
  };
}

function flagValues(flag: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] !== flag) continue;
    const value = process.argv[i + 1];
    if (!value || value.startsWith('--')) {
      throw new Error(`${flag} needs a value`);
    }
    values.push(value);
  }
  return values;
}

function flagValue(flag: string): string | null {
  const values = flagValues(flag);
  return values.length > 0 ? (values[values.length - 1] ?? null) : null;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function createGithubClient(repo: string): ReviewGithubClient {
  return {
    async listIssueComments(prNumber) {
      const text = execFileSync('gh', ['api', '--paginate', `repos/${repo}/issues/${prNumber}/comments`], {
        encoding: 'utf8'
      });
      // --paginate concatenates JSON arrays into a stream of array literals.
      const trimmed = text.trim();
      if (!trimmed) return [];
      try {
        const parsed = JSON.parse(trimmed) as GithubComment[] | GithubComment;
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        const comments: GithubComment[] = [];
        for (const chunk of trimmed.split(/\n(?=\[)/)) {
          const parsed = JSON.parse(chunk) as GithubComment[];
          if (Array.isArray(parsed)) comments.push(...parsed);
        }
        return comments;
      }
    },
    async createIssueComment(prNumber, body) {
      execFileSync('gh', ['api', `repos/${repo}/issues/${prNumber}/comments`, '-X', 'POST', '--input', '-'], {
        encoding: 'utf8',
        input: JSON.stringify({ body })
      });
    }
  };
}

async function main() {
  const breakingJsonPath = flagValue('--breaking-json');
  const repoRoot = flagValue('--repo-root') ?? process.cwd();
  const prRaw = flagValue('--pr');
  const headSha = flagValue('--head-sha');
  const dryRun = hasFlag('--dry-run') || process.env.DRY_RUN === '1';
  const manifestPaths = flagValues('--manifest');
  const displayManifestPaths = flagValues('--manifest-label');

  if (!breakingJsonPath || !prRaw || !headSha) {
    console.error(
      'usage: review-dependabot-bump.ts --breaking-json <file> --pr <n> --head-sha <sha> [--manifest <file>]... [--manifest-label <path>]... [--repo-root <dir>] [--dry-run]'
    );
    process.exit(2);
  }
  const prNumber = Number(prRaw);
  if (!Number.isInteger(prNumber) || prNumber <= 0) {
    console.error('review-dependabot-bump.ts: --pr must be a positive integer');
    process.exit(2);
  }

  const classify = JSON.parse(readFileSync(breakingJsonPath, 'utf8')) as ClassifyResult;
  if (!classify || !Array.isArray(classify.breaking) || !Array.isArray(classify.changes)) {
    console.error('review-dependabot-bump.ts: --breaking-json must be classify-lockfile-update output');
    process.exit(2);
  }

  const manifests = manifestPaths.map((filePath, index) => {
    const loaded = loadPackageManifest(filePath);
    const label = displayManifestPaths[index];
    return label ? { ...loaded, path: label } : loaded;
  });

  const repo = process.env.GH_REPO;
  const github = dryRun || !repo ? undefined : createGithubClient(repo);

  const result = await runDependabotBumpReview({
    classify,
    manifests,
    repoRoot,
    prNumber,
    headSha,
    apiKey: process.env.DEEPSEEK_API_KEY,
    dryRun,
    checksConfirmed: true,
    github
  });

  if (dryRun) {
    console.error('DRY RUN: DeepSeek review comment not posted');
    console.error(result.commentBody);
  } else if (result.commentPosted) {
    console.error(`Posted DeepSeek review comment on PR #${prNumber}`);
  } else if (github) {
    console.error(`DeepSeek review comment for ${headSha} already present; not reposting`);
  }

  process.stdout.write(`${result.decision}\t${result.reason}\n`);
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.stdout.write('hold\tDeepSeek review crashed; holding for the owner.\n');
    process.exit(0);
  });
}
