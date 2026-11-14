import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { RollFeedInputError } from './feed.js';
import { parseCreateRollBody } from './lab.js';

const recipe = { schemaVersion: 1, name: 'named' };

describe('parseCreateRollBody', () => {
  it('reads recipe, seed, engine, and an optional parent', () => {
    assert.deepEqual(
      parseCreateRollBody({
        recipe,
        seed: 'alpha',
        engineVersion: '2.0.0',
        parentRollId: 'roll-1',
        name: 'named'
      }),
      { recipe, seed: 'alpha', engineVersion: '2.0.0', parentRollId: 'roll-1', name: 'named' }
    );
  });

  it('omits a null parent so the roll starts a thread', () => {
    const parsed = parseCreateRollBody({ recipe, seed: 'alpha', engineVersion: '2.0.0', parentRollId: null });
    assert.equal(parsed.parentRollId, undefined);
  });

  it('rejects a body that is not a recipe save', () => {
    assert.throws(() => parseCreateRollBody(null), RollFeedInputError);
    assert.throws(() => parseCreateRollBody({ seed: '', engineVersion: '2.0.0' }), RollFeedInputError);
    assert.throws(
      () => parseCreateRollBody({ recipe, seed: 'alpha', engineVersion: '2.0.0', parentRollId: '  ' }),
      RollFeedInputError
    );
  });
});
