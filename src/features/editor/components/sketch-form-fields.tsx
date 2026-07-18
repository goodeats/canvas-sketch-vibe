import type { SketchDocument, SketchListItem } from '@shared/sketch';
import { DesignPanels } from './panels/design-panels';

interface SketchFormFieldsProps {
  /** Live document: form draft merged onto persisted metadata (same shape as `sketches/*.json`). */
  previewSketch: SketchDocument;
  /** Saved list row from the API; used for export id/timestamps, not for param bindings. */
  persistedSketch: SketchListItem | null;
}

export function SketchFormFields({ previewSketch, persistedSketch }: SketchFormFieldsProps) {
  return (
    <DesignPanels previewSketch={previewSketch} persistedSketch={persistedSketch} />
  );
}
