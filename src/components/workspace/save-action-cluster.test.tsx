import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { formatSaveActionStatusLabel, SaveActionCluster } from '@/components/workspace/save-action-cluster';

describe('formatSaveActionStatusLabel', () => {
  it('names each save status for shared Lab and sketch chrome', () => {
    expect(formatSaveActionStatusLabel('saved')).toBe('Saved');
    expect(formatSaveActionStatusLabel('saving')).toBe('Saving…');
    expect(formatSaveActionStatusLabel('unsaved')).toBe('Unsaved changes');
  });
});

describe('SaveActionCluster', () => {
  it('renders the primary action while unsaved', () => {
    const html = renderToStaticMarkup(
      <SaveActionCluster status="unsaved" primaryLabel="Save" onPrimary={() => undefined} />
    );
    expect(html).toContain('Unsaved changes');
    expect(html).toContain('Save');
  });

  it('hides the primary action when already saved', () => {
    const html = renderToStaticMarkup(
      <SaveActionCluster status="saved" primaryLabel="Save" onPrimary={() => undefined} />
    );
    expect(html).toContain('Saved');
    expect(html).not.toContain('>Save<');
  });
});
