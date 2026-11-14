import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { intentFormData, readIntent } from './intent-form';

describe('intent form helpers', () => {
  it('round-trips intent and JSON payload', async () => {
    const formData = intentFormData('save', { name: 'Field' });
    const request = new Request('http://localhost/sketches/a', { method: 'POST', body: formData });
    assert.deepEqual(await readIntent(request), { intent: 'save', payload: { name: 'Field' } });
  });

  it('omits payload when none is given', async () => {
    const request = new Request('http://localhost/sketches/a', {
      method: 'POST',
      body: intentFormData('delete')
    });
    assert.deepEqual(await readIntent(request), { intent: 'delete', payload: undefined });
  });
});
