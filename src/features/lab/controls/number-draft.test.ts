import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { isPartialNumberDraft, numberDraftCommit } from './number-draft';

describe('numberDraftCommit', () => {
  it('keeps partial decimals local while typing 0.3', () => {
    assert.deepEqual(numberDraftCommit('0', false), { emit: false });
    assert.deepEqual(numberDraftCommit('0.', false), { emit: false });
    assert.deepEqual(numberDraftCommit('0.3', false), { emit: true, value: 0.3 });
  });

  it('accepts a leading-dot decimal once a digit follows', () => {
    assert.deepEqual(numberDraftCommit('.', false), { emit: false });
    assert.deepEqual(numberDraftCommit('.3', false), { emit: true, value: 0.3 });
    assert.deepEqual(numberDraftCommit('-.5', false), { emit: true, value: -0.5 });
  });

  it('waits for digits after a trailing decimal point', () => {
    assert.deepEqual(numberDraftCommit('12.', false), { emit: false });
    assert.deepEqual(numberDraftCommit('12.5', false), { emit: true, value: 12.5 });
  });

  it('emits the empty value when the field is cleared', () => {
    assert.deepEqual(numberDraftCommit('', false), { emit: true, value: '' });
    assert.deepEqual(numberDraftCommit('   ', false), { emit: true, value: '' });
  });

  it('commits partial or invalid text on blur so validation can point at it', () => {
    assert.deepEqual(numberDraftCommit('.', true), { emit: true, value: '.' });
    assert.deepEqual(numberDraftCommit('0', true), { emit: true, value: 0 });
    assert.deepEqual(numberDraftCommit('abc', false), { emit: false });
    assert.deepEqual(numberDraftCommit('abc', true), { emit: true, value: 'abc' });
  });
});

describe('isPartialNumberDraft', () => {
  it('recognizes in-progress decimal forms but not arbitrary letters', () => {
    assert.equal(isPartialNumberDraft('-'), true);
    assert.equal(isPartialNumberDraft('.'), true);
    assert.equal(isPartialNumberDraft('0.'), false);
    assert.equal(isPartialNumberDraft('1e'), true);
    assert.equal(isPartialNumberDraft('abc'), false);
  });
});
