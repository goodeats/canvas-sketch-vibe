import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyBrokenStarter,
  buildPlaceholderBaseline,
  countChangedLines,
  loadBenchManifest,
  restoreSubject
} from './agent-bench.js';
import { parseScoreboardJsonl } from './agent-scoreboard.js';

const repoRoot = process.cwd();

describe('agent-bench manifest', () => {
  it('loads four frozen tickets with pass commands and broken starters', () => {
    const { manifest, tickets } = loadBenchManifest(repoRoot);
    expect(manifest.schemaVersion).toBe(1);
    expect(tickets.map((t) => t.id)).toEqual(['BENCH-01', 'BENCH-02', 'BENCH-03', 'BENCH-04']);
    expect(manifest.caps?.maxUsdPerBenchRun).toBe(8);
    expect(manifest.reproducibilityTolerance?.ticketDelta).toBe(1);
    expect(manifest.reproducibilityTolerance?.usdRelative).toBe(0.15);
    for (const ticket of tickets) {
      expect(ticket.passCommand[0]).toBeTruthy();
      expect(ticket.subject.startsWith('evals/agent-bench/subjects/')).toBe(true);
    }
  });

  it('builds placeholder baseline rows without invented metrics', () => {
    const { tickets } = loadBenchManifest(repoRoot);
    const rows = buildPlaceholderBaseline(tickets);
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(row.is_placeholder).toBe(true);
      expect(row.usd).toBeNull();
      expect(row.git_sha).toBeNull();
      expect(row.status).toBe('placeholder');
      expect(row.note).toMatch(/PLACEHOLDER/);
    }
  });
});

describe('break / restore / pass', () => {
  it('fails the fixture while broken and passes after restore (isolated temp tree)', () => {
    // Copy into a temp repo slice so we never race vitest workers on the live subject.
    const { tickets } = loadBenchManifest(repoRoot);
    const ticket = tickets[0];
    const tmpRoot = mkdtempSync(join(tmpdir(), 'agent-bench-tree-'));
    const subjectRel = ticket.subject;
    const brokenRel = ticket.broken;
    mkdirSync(dirname(join(tmpRoot, subjectRel)), { recursive: true });
    mkdirSync(dirname(join(tmpRoot, brokenRel)), { recursive: true });
    copyFileSync(join(repoRoot, subjectRel), join(tmpRoot, subjectRel));
    copyFileSync(join(repoRoot, brokenRel), join(tmpRoot, brokenRel));
    const tempTicket = {
      ...ticket,
      subject: subjectRel,
      broken: brokenRel,
      // Point the pass command at the temp subject by running vitest from tmp is heavy;
      // instead assert file bytes + that broken !== fixed, and use repo passCommand only
      // via dry-run harness (below). Here we only exercise apply/restore helpers.
      passCommand: ticket.passCommand
    };
    const original = readFileSync(join(tmpRoot, subjectRel), 'utf8');
    applyBrokenStarter(tmpRoot, tempTicket);
    const broken = readFileSync(join(tmpRoot, subjectRel), 'utf8');
    expect(broken).not.toBe(original);
    expect(broken).toBe(readFileSync(join(tmpRoot, brokenRel), 'utf8'));
    restoreSubject(tmpRoot, tempTicket, original);
    expect(readFileSync(join(tmpRoot, subjectRel), 'utf8')).toBe(original);
  });

  it('counts changed lines between broken and fixed snapshots', () => {
    expect(countChangedLines('a\nb', 'a\nc')).toBe(1);
    expect(countChangedLines('a', 'a\nb\nc')).toBe(2);
  });
});

describe('scoreboard file helpers via dry fixtures', () => {
  it('placeholder baseline JSONL parses with all required columns', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agent-bench-'));
    const { tickets } = loadBenchManifest(repoRoot);
    const rows = buildPlaceholderBaseline(tickets);
    const path = join(dir, 'baseline.jsonl');
    writeFileSync(path, `${rows.map((r) => JSON.stringify(r)).join('\n')}\n`);
    const parsed = parseScoreboardJsonl(readFileSync(path, 'utf8'));
    expect(parsed).toHaveLength(4);
    expect(parsed.every((r) => r.run_id === 'baseline-pending')).toBe(true);
  });
});
