import type { SketchListItem } from '@shared/sketch';
import { DesignPanels } from './panels/DesignPanels';

interface SketchFormFieldsProps {
  selectedSketch: SketchListItem | null;
}

export function SketchFormFields({ selectedSketch }: SketchFormFieldsProps) {
  return <DesignPanels selectedSketch={selectedSketch} />;
}
