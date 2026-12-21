import type { LabIssue } from '@shared/rolls/lab';
import type { LayerDraft } from '../lab-draft';
import type { LayerSwatchHidden, SwatchField } from '../lab-swatches';

/** Apply a mutation to a cloned layer draft, then notify the parent. */
export type EditLayer = (change: (next: LayerDraft) => void) => void;

export type LayerGroupProps = {
  prefix: string;
  layer: LayerDraft;
  issues: LabIssue[];
  edit: EditLayer;
  swatchHidden?: LayerSwatchHidden;
  onSwatchHiddenChange?: (field: SwatchField, hidden: boolean[]) => void;
  /** Lets the image stack's + button open the photo picker before an entry exists. */
  registerImagePicker?: (open: (() => void) | null) => void;
};
