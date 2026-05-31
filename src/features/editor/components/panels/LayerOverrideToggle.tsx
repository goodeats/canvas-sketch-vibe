import { Link2Icon, Unlink2Icon } from 'lucide-react';
import type { LayerParamGroup } from '@shared/sketch';
import { Button } from '@/components/ui/button';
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
    <Button
      type="button"
      variant={isOverridden ? 'secondary' : 'ghost'}
      size="icon-sm"
      aria-label={isOverridden ? 'Using layer-specific values (click to inherit sketch defaults)' : 'Inheriting sketch defaults (click to override on this layer)'}
      title={isOverridden ? 'Override — this layer has its own values' : 'Inherit — follows sketch defaults (edit shared values below)'}
      onClick={() => toggleOverride(!isOverridden)}
    >
      {isOverridden ? <Unlink2Icon className="size-3.5" /> : <Link2Icon className="size-3.5" />}
    </Button>
  );
}
