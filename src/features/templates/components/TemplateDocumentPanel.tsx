import type { TemplateDocument } from '@shared/templates';
import { SidebarNumberField, SidebarPanelStack, SidebarPercentSlider } from '@/components/sidebar';
import { TemplateStepsPanel } from './TemplateStepsPanel';

interface TemplateDocumentPanelProps {
  document: TemplateDocument;
  onChange: (document: TemplateDocument) => void;
}

export function TemplateDocumentPanel({ document, onChange }: TemplateDocumentPanelProps) {
  const update = (patch: Partial<TemplateDocument>) => {
    onChange({ ...document, ...patch });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-sm font-semibold tracking-tight">Triangle</h2>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Size becomes circumradius via size ÷ √3. Preview is black outline only.
        </p>
      </div>

      <SidebarNumberField
        id="template-size"
        label="Size"
        value={document.size}
        onValueChange={(size) => update({ size: Math.max(8, size) })}
        compact
        inputProps={{ min: 8, max: 400, step: 1 }}
      />

      <SidebarPercentSlider
        id="template-inset"
        label="Inset"
        value={document.inset}
        onValueChange={(inset) => update({ inset })}
        min={0.1}
        max={0.9}
        step={0.01}
      />
      <p className="text-[11px] leading-snug text-muted-foreground">
        0.5 is a flat equilateral edge. Lower bows inward; higher bows outward.
      </p>

      <SidebarNumberField
        id="template-rotation"
        label="Rotation"
        value={document.rotationDeg}
        onValueChange={(rotationDeg) => update({ rotationDeg })}
        compact
        inputProps={{ min: -180, max: 180, step: 1 }}
      />

      <SidebarPanelStack>
        <TemplateStepsPanel document={document} onChange={onChange} />
      </SidebarPanelStack>
    </div>
  );
}
