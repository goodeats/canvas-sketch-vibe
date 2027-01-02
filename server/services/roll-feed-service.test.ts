import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ENGINE_VERSION, generate, parseRecipe, renderSvg } from '@canvas-sketch-vibe/triangle-core';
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
    pngWidth: parsed.canvas.width,
    scene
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
      assert.match(original.filename, /traingles-feed-export-seed-a-64x48\.png/);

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

  it('resolves recipe.base.rollId in create bodies and rejects unusable bases', () => {
    const { store, roll, feed } = feedWithRoll();
    try {
      const sourceScene = store.getRollScene(roll.id);
      assert.ok(sourceScene);
      const seed = 'rollid-target';
      const inline = parseRecipe({
        ...recipe,
        base: { scene: sourceScene, lock: ['position'] }
      });
      const expected = renderPng(renderSvg(generate(inline, seed, ENGINE_VERSION)));

      const created = feed.createJson({
        recipe: { ...recipe, base: { rollId: roll.id, lock: ['position'] } },
        seed,
        engineVersion: ENGINE_VERSION
      });
      assert.equal(created.kind, 'json');
      if (created.kind !== 'json') return;
      assert.equal(created.status, 201);
      const createdId = (created.body as { roll: { id: string } }).roll.id;
      assert.deepEqual(store.getRollPng(createdId).png, expected);

      const both = feed.createJson({
        recipe: {
          ...recipe,
          base: { scene: sourceScene, rollId: roll.id, lock: ['position'] }
        },
        seed,
        engineVersion: ENGINE_VERSION
      });
      assert.equal(both.kind, 'json');
      if (both.kind === 'json') {
        assert.equal(both.status, 400);
        assert.match((both.body as { message: string }).message, /exactly one of .*scene.*rollId/);
      }

      const missing = feed.createJson({
        recipe: { ...recipe, base: { rollId: 'missing-roll', lock: ['position'] } },
        seed,
        engineVersion: ENGINE_VERSION
      });
      assert.equal(missing.kind, 'json');
      if (missing.kind === 'json') {
        assert.equal(missing.status, 404);
        assert.match((missing.body as { message: string }).message, /no roll with id "missing-roll"/);
      }

      const oldPin = feed.createJson({
        recipe: { ...recipe, base: { rollId: roll.id, lock: ['position'] } },
        seed,
        engineVersion: '2.1.0'
      });
      assert.equal(oldPin.kind, 'json');
      if (oldPin.kind === 'json') {
        assert.equal(oldPin.status, 400);
        assert.match((oldPin.body as { message: string }).message, /engine 2\.1\.0 does not support base/);
      }

      const revision = store.getRevision('feed-export');
      const bare = store.addRoll({
        revisionId: revision.revisionId,
        seed: 'no-scene',
        engineVersion: ENGINE_VERSION,
        itemCount: sourceScene.items.length,
        png: expected,
        pngWidth: recipe.canvas.width
      });
      const noScene = feed.createJson({
        recipe: { ...recipe, base: { rollId: bare.id, lock: ['position'] } },
        seed,
        engineVersion: ENGINE_VERSION
      });
      assert.equal(noScene.kind, 'json');
      if (noScene.kind === 'json') {
        assert.equal(noScene.status, 400);
        assert.match((noScene.body as { message: string }).message, /has no stored scene/);
        assert.match((noScene.body as { message: string }).message, /2\.2\.0/);
      }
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
        const body = listed.body as { rolls: { id: string }[]; starred: boolean };
        assert.equal(listed.status, 200);
        assert.equal(body.rolls[0]?.id, roll.id);
        assert.equal(body.starred, false);
      }

      const starred = feed.listJson(new URL('http://localhost/api/rolls?starred=true'));
      assert.equal(starred.kind, 'json');
      if (starred.kind === 'json') assert.equal((starred.body as { rolls: unknown[] }).rolls.length, 0);

      const badCursor = feed.listJson(new URL('http://localhost/api/rolls?cursor=nope'));
      assert.equal(badCursor.kind, 'json');
      if (badCursor.kind === 'json') assert.equal(badCursor.status, 400);

      const one = feed.getJson(roll.id);
      assert.equal(one.kind, 'json');
      if (one.kind === 'json') {
        assert.equal((one.body as { roll: { parentRollId: string | null } }).roll.parentRollId, null);
      }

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

  it('re-rolls a child of that node and returns the thread newest-first', async () => {
    const { store, roll, feed } = feedWithRoll();
    try {
      const parentBefore = store.getRollFeed(roll.id);
      const same = feed.reroll(roll.id, {});
      assert.equal(same.kind, 'json');
      if (same.kind !== 'json') return;
      assert.equal(same.status, 201);
      const child = (
        same.body as {
          roll: {
            id: string;
            seed: string;
            parentRollId: string | null;
            engineVersion: string;
            revision: number;
          };
        }
      ).roll;
      assert.equal(child.parentRollId, roll.id);
      assert.notEqual(child.seed, parentBefore.seed);
      assert.equal(child.engineVersion, parentBefore.engineVersion);
      assert.equal(child.revision, parentBefore.revision);
      assert.deepEqual(store.getRollFeed(roll.id), parentBefore);

      const oldRecipe = { ...recipe, name: 'old-pin' };
      const oldRevision = store.saveRecipe(oldRecipe, { engineVersion: '1.0.0' }).revision;
      const oldScene = generate(oldRevision.recipe, 'pinned-old', '1.0.0');
      const olderPin = store.addRoll({
        revisionId: oldRevision.revisionId,
        seed: 'pinned-old',
        engineVersion: '1.0.0',
        itemCount: oldScene.items.length,
        png: renderPng(renderSvg(oldScene)),
        pngWidth: oldRevision.recipe.canvas.width
      });
      const current = feed.reroll(olderPin.id, { engine: 'current' });
      assert.equal(current.kind, 'json');
      if (current.kind !== 'json') return;
      assert.equal(current.status, 201);
      const upgradedChild = (
        current.body as {
          roll: {
            id: string;
            seed: string;
            parentRollId: string | null;
            engineVersion: string;
            revision: number;
          };
        }
      ).roll;
      assert.equal(upgradedChild.parentRollId, olderPin.id);
      assert.equal(upgradedChild.engineVersion, ENGINE_VERSION);
      assert.notEqual(upgradedChild.seed, 'pinned-old');
      assert.equal(upgradedChild.revision, 2);
      const stillOld = store.getRollFeed(olderPin.id);
      assert.equal(stillOld.engineVersion, '1.0.0');
      assert.equal(stillOld.seed, 'pinned-old');
      assert.equal(stillOld.revision, 1);
      assert.equal(store.getRevision('old-pin', 1).engineVersion, '1.0.0');

      const thread = feed.thread(olderPin.id);
      assert.equal(thread.kind, 'json');
      if (thread.kind !== 'json') return;
      assert.equal(thread.status, 200);
      const body = thread.body as {
        rootId: string;
        children: { id: string; summary: string | null }[];
      };
      assert.equal(body.rootId, olderPin.id);
      assert.equal(body.children[0]?.id, upgradedChild.id);
      assert.equal(body.children[0]?.summary, `new seed · engine 1.0.0 → ${ENGINE_VERSION}`);

      const rootThread = feed.thread(roll.id);
      assert.equal(rootThread.kind, 'json');
      if (rootThread.kind === 'json') {
        const rooted = rootThread.body as { children: { id: string; summary: string | null }[] };
        assert.equal(rooted.children[0]?.id, child.id);
        assert.equal(rooted.children[0]?.summary, 'new seed');
      }

      const missing = feed.reroll('missing-roll', { engine: 'same' });
      assert.equal(missing.kind, 'json');
      if (missing.kind === 'json') assert.equal(missing.status, 404);
      const bad = feed.reroll(roll.id, { engine: 'latest' });
      assert.equal(bad.kind, 'json');
      if (bad.kind === 'json') assert.equal(bad.status, 400);
      const absent = feed.thread('missing-roll');
      assert.equal(absent.kind, 'json');
      if (absent.kind === 'json') assert.equal(absent.status, 404);
    } finally {
      store.close();
    }
  });

  it('creates a roll from recipe JSON, parents it, and refuses an invalid recipe', () => {
    const { store, roll, feed } = feedWithRoll();
    try {
      const revisionBefore = store.getRevision('feed-export').revision;
      const same = feed.createJson({ recipe, seed: 'seed-b', engineVersion: ENGINE_VERSION });
      assert.equal(same.kind, 'json');
      if (same.kind !== 'json') return;
      assert.equal(same.status, 201);
      assert.equal((same.body as { created?: boolean }).created, true);
      assert.equal(store.getRevision('feed-export').revision, revisionBefore);
      const saved = (same.body as { roll: { id: string; parentRollId: string | null; seed: string } }).roll;
      assert.equal(saved.seed, 'seed-b');
      assert.equal(saved.parentRollId, null);

      const changed = {
        ...recipe,
        canvas: { ...recipe.canvas, background: '#abcdef' }
      };
      const child = feed.createJson({
        recipe: changed,
        seed: 'seed-c',
        engineVersion: ENGINE_VERSION,
        parentRollId: roll.id
      });
      assert.equal(child.kind, 'json');
      if (child.kind !== 'json') return;
      assert.equal(child.status, 201);
      assert.equal((child.body as { created?: boolean }).created, true);
      const childRoll = (child.body as { roll: { id: string; parentRollId: string | null } }).roll;
      assert.equal(childRoll.parentRollId, roll.id);
      assert.equal(store.getRevision('feed-export').revision, revisionBefore + 1);
      assert.equal(store.getRollFeed(roll.id).engineVersion, ENGINE_VERSION);

      const invalid = feed.createJson({
        recipe: { ...recipe, canvas: { ...recipe.canvas, width: 0 } },
        seed: 'nope',
        engineVersion: ENGINE_VERSION
      });
      assert.equal(invalid.kind, 'json');
      if (invalid.kind !== 'json') return;
      assert.equal(invalid.status, 400);
      const issues = (invalid.body as { issues: { path: string }[] }).issues;
      assert.equal(
        issues.some((issue) => issue.path === 'canvas.width'),
        true
      );
      assert.equal(store.getRevision('feed-export').revision, revisionBefore + 1);

      const rejected = feed.createJson({
        recipe: {
          ...recipe,
          layers: [
            {
              designs: {
                ...recipe.layers[0]?.designs,
                fill: { basis: 'range', from: '#000000', to: '#ffffff' }
              }
            }
          ]
        },
        seed: 'range-seed',
        engineVersion: '1.0.0'
      });
      assert.equal(rejected.kind, 'json');
      if (rejected.kind !== 'json') return;
      assert.equal(rejected.status, 400);
      assert.match((rejected.body as { message: string }).message, /engine 1\.0\.0/);

      const nameless = feed.createJson({
        recipe: { ...recipe, name: undefined },
        seed: 'nameless',
        engineVersion: ENGINE_VERSION
      });
      assert.equal(nameless.kind, 'json');
      if (nameless.kind === 'json') {
        assert.equal(nameless.status, 400);
        assert.deepEqual(nameless.body, {
          message: 'Add a name before saving.',
          issues: [{ path: 'name', message: 'Add a name before saving.' }]
        });
      }

      const missingEngine = feed.createJson({ recipe, seed: 'z', engineVersion: '9.9.9' });
      assert.equal(missingEngine.kind, 'json');
      if (missingEngine.kind === 'json') assert.equal(missingEngine.status, 409);

      const missingParent = feed.createJson({
        recipe,
        seed: 'z',
        engineVersion: ENGINE_VERSION,
        parentRollId: 'missing-parent'
      });
      assert.equal(missingParent.kind, 'json');
      if (missingParent.kind === 'json') assert.equal(missingParent.status, 404);

      const opened = feed.openLab(new URL(`http://127.0.0.1/lab?rollId=${roll.id}`));
      assert.equal(opened.error, null);
      assert.equal(opened.source?.kind, 'roll');
      assert.equal(opened.source?.seed, 'seed-a');
      assert.equal(opened.source?.parentRollId, roll.id);
      assert.equal(opened.source?.engineVersion, roll.engineVersion);
      assert.deepEqual(
        opened.threadFrames?.map((frame) => frame.id),
        [roll.id, childRoll.id]
      );
      assert.equal(opened.threadFrames?.[0]?.seed, 'seed-a');
      assert.equal(opened.threadFrames?.[1]?.seed, 'seed-c');
      assert.equal(opened.threadFrames?.[0]?.canvasWidth, recipe.canvas.width);
      assert.equal(opened.threadFrames?.[0]?.canvasHeight, recipe.canvas.height);
      assert.equal(
        opened.presets.some((preset) => preset.name === 'green-field'),
        true
      );
      assert.equal(
        opened.presets.every((preset) => !('recipe' in preset)),
        true
      );

      const fresh = feed.openLab(new URL('http://127.0.0.1/lab?recipe=feed-export'));
      assert.equal(fresh.source?.kind, 'recipe');
      assert.notEqual(fresh.source?.seed, 'seed-a');
      assert.equal(fresh.source?.parentRollId, null);

      const bare = feed.openLab(new URL('http://127.0.0.1/lab'));
      assert.equal(bare.source, null);
      assert.equal(bare.error, null);
    } finally {
      store.close();
    }
  });

  it('skips a duplicate tip frame and still appends a changed child (PAT-508)', () => {
    const { store, roll, feed } = feedWithRoll();
    try {
      const rollsBefore = store.listRolls().length;
      const duplicate = feed.createJson({
        recipe,
        seed: 'seed-a',
        engineVersion: ENGINE_VERSION,
        parentRollId: roll.id
      });
      assert.equal(duplicate.kind, 'json');
      if (duplicate.kind !== 'json') return;
      assert.equal(duplicate.status, 200);
      assert.equal((duplicate.body as { created?: boolean }).created, false);
      assert.equal((duplicate.body as { roll: { id: string } }).roll.id, roll.id);
      assert.equal(store.listRolls().length, rollsBefore);

      const changed = {
        ...recipe,
        canvas: { ...recipe.canvas, background: '#00ff00' }
      };
      const child = feed.createJson({
        recipe: changed,
        seed: 'seed-a',
        engineVersion: ENGINE_VERSION,
        parentRollId: roll.id
      });
      assert.equal(child.kind, 'json');
      if (child.kind !== 'json') return;
      assert.equal(child.status, 201);
      assert.equal((child.body as { created?: boolean }).created, true);
      const childId = (child.body as { roll: { id: string; parentRollId: string | null } }).roll.id;
      assert.notEqual(childId, roll.id);
      assert.equal((child.body as { roll: { parentRollId: string | null } }).roll.parentRollId, roll.id);

      // Returning to an earlier look is allowed when it differs from the tip.
      const returnToTipLook = feed.createJson({
        recipe,
        seed: 'seed-a',
        engineVersion: ENGINE_VERSION,
        parentRollId: childId
      });
      assert.equal(returnToTipLook.kind, 'json');
      if (returnToTipLook.kind !== 'json') return;
      assert.equal(returnToTipLook.status, 201);
      assert.equal((returnToTipLook.body as { created?: boolean }).created, true);
      assert.notEqual((returnToTipLook.body as { roll: { id: string } }).roll.id, childId);
    } finally {
      store.close();
    }
  });

  it('exports physical print sizes with real SVG units, bleed, and crop marks', async () => {
    const { store, roll, feed } = feedWithRoll();
    try {
      const print = feed.png(roll.id, null, {
        size: '18x24',
        dpi: null,
        bleed: null,
        crop: null
      });
      assert.equal(print.kind, 'file');
      if (print.kind !== 'file') return;
      const bytes = Buffer.from(print.body);
      assert.equal(bytes.readUInt32BE(16), 5400);
      assert.equal(bytes.readUInt32BE(20), 7200);
      assert.match(print.filename, /^traingles-.*-poster-18x24-300dpi\.png$/);

      const bleed = feed.png(roll.id, null, {
        size: '18x24',
        dpi: null,
        bleed: '1',
        crop: '1'
      });
      assert.equal(bleed.kind, 'file');
      if (bleed.kind !== 'file') return;
      const bleedBytes = Buffer.from(bleed.body);
      assert.equal(bleedBytes.readUInt32BE(16), 5475);
      assert.equal(bleedBytes.readUInt32BE(20), 7275);
      assert.match(bleed.filename, /^traingles-.*-poster-18x24-300dpi-bleed-marks\.png$/);

      const svg = feed.svg(roll.id, null, {
        size: '18x24',
        dpi: null,
        bleed: null,
        crop: null
      });
      assert.equal(svg.kind, 'file');
      if (svg.kind !== 'file' || typeof svg.body !== 'string') return;
      assert.match(svg.body, /width="18in" height="24in"/);
      assert.doesNotMatch(svg.body, /<line /);

      const markedSvg = feed.svg(roll.id, null, {
        size: '18x24',
        dpi: null,
        bleed: null,
        crop: '1'
      });
      assert.equal(markedSvg.kind, 'file');
      if (markedSvg.kind !== 'file' || typeof markedSvg.body !== 'string') return;
      assert.equal(markedSvg.body.match(/<line /g)?.length, 8);

      const both = feed.png(roll.id, '128', {
        size: '18x24',
        dpi: null,
        bleed: null,
        crop: null
      });
      assert.equal(both.kind, 'json');
      if (both.kind === 'json') {
        assert.equal(both.status, 400);
        assert.match((both.body as { message: string }).message, /mutually exclusive/);
      }
    } finally {
      store.close();
    }
  });
});
