import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate, renderSvg } from '@canvas-sketch-vibe/triangle-core';
import { renderPng } from '@canvas-sketch-vibe/triangle-core/png';
import { openStore } from '@canvas-sketch-vibe/triangle-core/store';
import Database from 'better-sqlite3';
import { describe, it } from 'vitest';
import { createRollFeed } from './roll-feed-service.js';

const recipe = {
  schemaVersion: 1,
  name: 'feed-export',
  canvas: { width: 64, height: 48, background: '#112233' },
  layers: [
    {
      designs: {
        layout: { style: 'random', count: 1 },
        size: { min: 20, max: 20, format: 'percent', basis: 'canvas-width' },
        palette: ['#ffffff'],
        fill: { basis: 'defined', color: '#ffffff' }
      }
    }
  ]
};

function feedWithRoll() {
  const path = join(mkdtempSync(join(tmpdir(), 'roll-api-')), 'art.sqlite');
  const store = openStore(path);
  const revision = store.saveRecipe(recipe).revision;
  const { recipe: parsed } = store.getRevision(revision.name, revision.revision);
  const scene = generate(parsed, 'seed-a');
  const png = renderPng(renderSvg(scene));
  const roll = store.addRoll({
    revisionId: revision.revisionId,
    seed: 'seed-a',
    engineVersion: scene.engineVersion,
    itemCount: scene.items.length,
    png,
    pngWidth: parsed.canvas.width
  });
  return { path, store, roll, feed: createRollFeed(store) };
}

describe('roll feed service', () => {
  it('returns the stored PNG when width is omitted and a resized PNG when width is set', async () => {
    const { store, roll, feed } = feedWithRoll();
    try {
      const original = feed.png(roll.id, null);
      assert.equal(original.kind, 'file');
      if (original.kind !== 'file') return;
      const originalBytes = Buffer.from(original.body);
      assert.equal(originalBytes.readUInt32BE(16), 64);
      assert.equal(originalBytes.readUInt32BE(20), 48);
      assert.match(original.filename, /feed-export-seed-a\.png/);

      const resized = feed.png(roll.id, '128');
      assert.equal(resized.kind, 'file');
      if (resized.kind !== 'file') return;
      const resizedBytes = Buffer.from(resized.body);
      assert.equal(resizedBytes.readUInt32BE(16), 128);
      assert.equal(resizedBytes.readUInt32BE(20), 96);

      const svg = feed.svg(roll.id, '100');
      assert.equal(svg.kind, 'file');
      if (svg.kind !== 'file' || typeof svg.body !== 'string') return;
      assert.match(svg.contentType, /image\/svg\+xml/);
      assert.match(svg.body, /width="100" height="75"/);

      const bad = feed.png(roll.id, '10');
      assert.equal(bad.kind, 'json');
      if (bad.kind !== 'json') return;
      assert.equal(bad.status, 400);
      assert.match((bad.body as { message: string }).message, /64 to 4096/);
    } finally {
      store.close();
    }
  });

  it('keeps the stored PNG when the pinned engine is missing and refuses a re-render', async () => {
    const { path, store, roll } = feedWithRoll();
    const rollId = roll.id;
    store.close();
    const sqlite = new Database(path);
    sqlite.prepare(`UPDATE rolls SET engine_version = '9.9.9' WHERE id = ?`).run(rollId);
    sqlite.close();
    const reopened = openStore(path);
    const feed = createRollFeed(reopened);
    try {
      const original = feed.png(rollId, null);
      assert.equal(original.kind, 'file');
      if (original.kind === 'file') assert.equal(Buffer.from(original.body).readUInt32BE(16), 64);

      const resized = feed.png(rollId, '128');
      assert.equal(resized.kind, 'json');
      if (resized.kind === 'json') {
        assert.equal(resized.status, 409);
        assert.match((resized.body as { message: string }).message, /9\.9\.9/);
      }

      const svg = feed.svg(rollId, null);
      assert.equal(svg.kind, 'json');
      if (svg.kind === 'json') assert.equal(svg.status, 409);

      const missing = feed.getJson('missing-roll');
      assert.equal(missing.kind, 'json');
      if (missing.kind === 'json') assert.equal(missing.status, 404);

      const star = feed.starJson(rollId, {});
      assert.equal(star.kind, 'json');
      if (star.kind === 'json') assert.equal(star.status, 400);
      const starred = feed.starJson(rollId, { starred: true });
      assert.equal(starred.kind, 'json');
      if (starred.kind === 'json') {
        assert.equal(starred.status, 200);
        assert.equal((starred.body as { roll: { starred: boolean } }).roll.starred, true);
      }
    } finally {
      reopened.close();
    }
  });

  it('rejects an invalid cursor as JSON and lists newest first', async () => {
    const { store, roll, feed } = feedWithRoll();
    try {
      const listed = feed.listJson(new URL('http://localhost/api/rolls'));
      assert.equal(listed.kind, 'json');
      if (listed.kind === 'json') {
        const body = listed.body as { rolls: { id: string }[]; view: string };
        assert.equal(listed.status, 200);
        assert.equal(body.rolls[0]?.id, roll.id);
        assert.equal(body.view, 'recent');
      }

      const starred = feed.listJson(new URL('http://localhost/api/rolls?view=starred'));
      assert.equal(starred.kind, 'json');
      if (starred.kind === 'json') assert.equal((starred.body as { rolls: unknown[] }).rolls.length, 0);

      const badCursor = feed.listJson(new URL('http://localhost/api/rolls?cursor=nope'));
      assert.equal(badCursor.kind, 'json');
      if (badCursor.kind === 'json') assert.equal(badCursor.status, 400);

      const recipes = feed.recipesJson();
      assert.equal(recipes.kind, 'json');
      if (recipes.kind === 'json') {
        assert.equal(recipes.status, 200);
        assert.equal((recipes.body as { recipes: { name: string }[] }).recipes[0]?.name, 'feed-export');
      }
    } finally {
      store.close();
    }
  });
});
