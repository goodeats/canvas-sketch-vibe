import type { PreviewMode } from '@features/preview/hooks/use-preview-mode';

export interface ToolbarExplorationContext {
  sketchName: string;
  sketchDescription?: string;
  sceneSummary: string;
  sketchType: string;
  selectedSketchId?: string;
  previewMode: PreviewMode;
  onPreviewModeChange: (mode: PreviewMode) => void;
  saveStatus?: 'saved' | 'unsaved' | 'saving';
}

export const defaultExplorationContext: ToolbarExplorationContext = {
  sketchName: 'Example Image Stack',
  sketchDescription:
    'Two composited source images on one layer — reorder or toggle visibility to see sampling change.',
  sceneSummary: 'Image triangle mosaic · Grid · Random',
  sketchType: 'imageTriangleMosaic',
  selectedSketchId: 'example-image-stack',
  previewMode: 'focus',
  onPreviewModeChange: () => undefined,
  saveStatus: 'unsaved'
};

export function formatSaveStatus(status: ToolbarExplorationContext['saveStatus']): string {
  switch (status) {
    case 'saved':
      return 'Saved';
    case 'saving':
      return 'Saving…';
    default:
      return 'Unsaved changes';
  }
}

export function formatFilename(selectedSketchId?: string): string {
  return selectedSketchId ? `${selectedSketchId}.json` : 'Unsaved';
}
