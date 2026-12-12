import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { describeSaveFailure, missingNameFailure, NAME_REQUIRED } from './lab-save-error';

describe('lab save failure', () => {
  it('keeps field issues inline and leaves the banner empty', () => {
    const failure = describeSaveFailure({
      message: 'recipe needs a name: set "name" in the JSON or pass one when saving',
      issues: [{ path: 'name', message: NAME_REQUIRED }]
    });
    assert.equal(failure.message, null);
    assert.deepEqual(failure.issues, [{ path: 'name', message: NAME_REQUIRED }]);
    assert.equal(failure.focus, 'name');
  });

  it('turns a store name error into the inline name error', () => {
    const failure = describeSaveFailure({
      message: 'recipe needs a name: set "name" in the JSON or pass one when saving'
    });
    assert.equal(failure.message, null);
    assert.deepEqual(failure.issues, [{ path: 'name', message: NAME_REQUIRED }]);
    assert.equal(failure.focus, 'name');
  });

  it('does not focus a field when the issue is not the name', () => {
    const failure = describeSaveFailure({
      issues: [{ path: 'canvas.width', message: 'Too small' }]
    });
    assert.equal(failure.message, null);
    assert.equal(failure.focus, null);
  });

  it('rewrites raw input JSON wording', () => {
    const failure = describeSaveFailure({ message: 'Expected JSON { recipe, seed, engineVersion }.' });
    assert.ok(failure.message);
    assert.doesNotMatch(failure.message, /JSON|engineVersion|\{/);
    assert.deepEqual(failure.issues, []);
  });

  it('rewrites raw engine wording', () => {
    const failure = describeSaveFailure({
      message: 'Engine version 9.9.9 is not retained in this build (available: 2.10.0; current 2.10.0).'
    });
    assert.equal(failure.message, 'That engine isn’t available. Pick another engine and try again.');
    assert.doesNotMatch(failure.message ?? '', /not retained|available: |current 2\.10\.0/);
  });

  it('rewrites missing roll ids, recipes, and stale scenes', () => {
    const missing = describeSaveFailure({ message: 'no roll with id "abc"' });
    assert.equal(missing.message, 'That roll isn’t available any more.');

    const missingRecipe = describeSaveFailure({ message: 'no stored recipe named or with id "abc"' });
    assert.equal(missingRecipe.message, 'That recipe isn’t in your library any more.');

    const stale = describeSaveFailure({
      message:
        'roll "abc" has no stored scene (saved before engine 2.2.0); re-roll it on engine 2.2.0 or later'
    });
    assert.match(stale.message ?? '', /saved before this engine/);
  });

  it('rewrites other internal field names', () => {
    const failure = describeSaveFailure({ message: 'parentRollId must be a roll id.' });
    assert.equal(failure.message, 'Could not save. Check the recipe, seed, and engine, then try again.');
  });

  it('hides unexpected JSON-shaped store text behind a plain fallback', () => {
    const failure = describeSaveFailure({
      message: '✖ Invalid input: expected number\n  → at canvas.width'
    });
    assert.equal(failure.message, 'Could not save. Try again.');
  });

  it('keeps a plain message and falls back when the response has none', () => {
    assert.equal(describeSaveFailure({ message: 'Network unavailable.' }).message, 'Network unavailable.');
    assert.equal(describeSaveFailure(null).message, 'Could not save. Try again.');
    assert.deepEqual(describeSaveFailure(null).issues, []);
  });

  it('ignores malformed issues instead of rendering them', () => {
    const failure = describeSaveFailure({
      message: 'boom',
      issues: [{ path: 'name' }, null, 'nope', { path: 'name', message: 42 }]
    });
    assert.equal(failure.message, 'boom');
    assert.deepEqual(failure.issues, []);
  });

  it('provides the unchanged inline failure for the pre-request check', () => {
    assert.deepEqual(missingNameFailure(), {
      message: null,
      issues: [{ path: 'name', message: NAME_REQUIRED }],
      focus: 'name'
    });
  });
});
