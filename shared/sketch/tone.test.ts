import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { buildSketchDraft } from './defaults.js';
import { parsePersistedSketchDocument, sketchToneSchema } from './schemas.js';
import { defaultTone, type SketchTone, setSketchLayerTone, setToneAmountOn, snapToneAmount } from './tone.js';
import type { SketchDraft, SketchLayer } from './types.js';

const SOURCE_IMAGE = {
  id: 'story-image',
  path: 'story/poster.png',
  width: 2,
  height: 2,
  visible: true,
  opacity: 1
};

function firstLayer(draft: SketchDraft): SketchLayer {
  const layer = draft.layers[0];
  if (!layer) throw new Error('Expected a layer');
  return layer;
}

function draftWithImage() {
  const draft = buildSketchDraft('imageTriangleMosaic');
  firstLayer(draft).sourceImages = [SOURCE_IMAGE];
  return draft;
}

describe('sketch tone helpers', () => {
  it('enable writes the default tone and disable removes it', () => {
    const layer: { tone?: SketchTone } = {};

    setSketchLayerTone(layer, true);
    assert.deepEqual(layer.tone, {
      when: { match: { type: 'channel', channel: 'luminance', min: 0, max: 0.4 } },
      targets: ['fill'],
      mode: 'shift',
      amount: -0.2
    });

    setSketchLayerTone(layer, false);
    assert.equal(layer.tone, undefined);
  });

  it('amount snaps away from zero toward its previous sign', () => {
    const tone = defaultTone();

    setToneAmountOn(tone, 0);
    assert.equal(tone.amount, -0.01);

    setToneAmountOn(tone, 0.4);
    setToneAmountOn(tone, 0);
    assert.equal(tone.amount, 0.01);

    assert.equal(snapToneAmount(2, 0.2), 1);
    assert.equal(snapToneAmount(-2, -0.2), -1);
  });

  it('sketch tone schema rejects zero amount and duplicate targets', () => {
    assert.equal(
      sketchToneSchema.safeParse({
        when: { match: { type: 'channel', channel: 'luminance', min: 0, max: 0.4 } },
        amount: 0
      }).success,
      false
    );
    assert.equal(
      sketchToneSchema.safeParse({
        when: { match: { type: 'channel', channel: 'luminance', min: 0, max: 0.4 } },
        targets: ['fill', 'fill'],
        amount: -0.2
      }).success,
      false
    );
  });

  it('tone round-trips through save/reload while the layer has an image', () => {
    const draft = draftWithImage();
    firstLayer(draft).tone = defaultTone();

    const parsed = parsePersistedSketchDocument(draft);

    assert.deepEqual(parsed.layers?.[0]?.tone, defaultTone());
  });

  it('removing the last image also clears tone on reload', () => {
    const draft = draftWithImage();
    const layer = firstLayer(draft);
    layer.tone = defaultTone();
    layer.sourceImages = [];
    layer.sourceImage = undefined;

    const parsed = parsePersistedSketchDocument(draft);

    assert.equal(parsed.layers?.[0]?.tone, undefined);
  });
});
