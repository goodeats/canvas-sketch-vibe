import { createEmptyDraft } from '@features/sketches/model/sketch-draft';
import { expect, it } from 'vitest';
import { applySave, initial, move, recordEdit } from './use-sketch-history';

it('groups a long drag, separates fields and drops redo on a new edit', () => {
  const draft = createEmptyDraft();
  const group = { field: {}, time: 10, pointer: 1 };
  const first = recordEdit(initial(draft), { ...draft, name: 'a' }, group);
  const last = recordEdit(first, { ...draft, name: 'abc' }, { ...group, time: 1500 });
  const changed = recordEdit(
    last,
    { ...last.draft, description: 'text' },
    { ...group, field: {}, time: 1520 }
  );
  const back = move(changed, 'past');
  expect(back.draft).toEqual(last.draft);
  expect(move(back, 'past').draft).toEqual(draft);
  const branch = recordEdit(back, { ...draft, name: 'new' });
  expect(move(branch, 'future').draft.name).toBe('new');
});

it('restores deleted layer settings and order and invalidates deletion on the next edit', () => {
  const draft = createEmptyDraft();
  const layer = draft.layers?.[0];
  if (!layer) throw new Error('Missing default layer');
  const second = { ...layer, id: 'second', visible: false, name: 'Sky' };
  const start = { ...draft, layers: [second, layer], activeLayerId: second.id };
  const removed = recordEdit(initial(start), draft);
  expect(removed.deletion).toBeTruthy();
  const restored = move(removed, 'past');
  expect(restored.draft).toEqual(start);
  expect(move(restored, 'future').draft).toEqual(draft);
  expect(recordEdit(removed, { ...draft, name: 'new' }).deletion).toBeNull();
});

it('keeps undo across a save and returns to the normalized saved content on redo', () => {
  const draft = createEmptyDraft();
  const edited = recordEdit(initial(draft), { ...draft, name: ' Sky ' });
  const saved = applySave(edited, (d) => ({ ...d, name: d.name.trim() }));
  const back = move(saved, 'past');
  expect(back.draft).toEqual(draft);
  expect(move(back, 'future').draft).toEqual({ ...draft, name: 'Sky' });
});
