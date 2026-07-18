import type { LayerParamGroup } from '@shared/sketch';
import { SidebarInheritToggle } from '@/components/sidebar';
import {
  useLayerGroupOverridden,
  useToggleLayerGroupOverride
} from './useLayerGroupParamsPrefix';

interface LayerOverrideToggleProps {
  group: LayerParamGroup;
}

export function LayerOverrideToggle({ group }: LayerOverrideToggleProps) {
  const isOverridden = useLayerGroupOverridden(group);
  const toggleOverride = useToggleLayerGroupOverride(group);

  return (
    <SidebarInheritToggle
      inherited={!isOverridden}
      onToggle={(inherited) => toggleOverride(!inherited)}
    />
  );
}
