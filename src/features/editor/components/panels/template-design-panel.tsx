import type { SketchDraft } from '@shared/sketch';
import { resolveTemplateExampleId } from '@shared/sketch/template-selection';
import { TRIANGLE_TEMPLATE_EXAMPLES } from '@shared/templates';
import { ExternalLinkIcon } from 'lucide-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { SidebarPanel, SidebarSelectField } from '@/components/sidebar';
import { Button } from '@/components/ui/button';

/** Select value for a sketch that carries its own shape. Never saved. */
const OWN_SHAPE = 'own-shape';

export function TemplateDesignPanelForm() {
  const { control, getValues, setValue } = useFormContext<SketchDraft>();
  const [templateExampleId, templateDocument] = useWatch({
    control,
    name: ['params.templateExampleId', 'params.templateDocument']
  });
  const activeTemplateId = resolveTemplateExampleId(templateExampleId);
  const selectedExample = TRIANGLE_TEMPLATE_EXAMPLES.find((example) => example.id === activeTemplateId);

  const handleTemplateChange = (value: string) => {
    if (value === OWN_SHAPE) {
      return;
    }
    // One write, so a single undo brings the sketch's own shape back.
    setValue(
      'params',
      { ...getValues('params'), templateExampleId: value, templateDocument: undefined },
      { shouldDirty: true }
    );
  };

  return (
    <SidebarPanel title="Template">
      <div className="space-y-3 px-2 pb-2">
        <SidebarSelectField
          id="sketch-template-example"
          label="Shape template"
          value={templateDocument ? OWN_SHAPE : activeTemplateId}
          onValueChange={handleTemplateChange}
          options={[
            ...(templateDocument ? [{ value: OWN_SHAPE, label: "This sketch's shape" }] : []),
            ...TRIANGLE_TEMPLATE_EXAMPLES.map((example) => ({
              value: example.id,
              label: example.name
            }))
          ]}
        />
        {templateDocument ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            This sketch has its own copy of the shape. Editing a template won't change it. To edit the shape,
            use Save as template.
          </p>
        ) : (
          <>
            {selectedExample ? (
              <p className="text-xs leading-relaxed text-muted-foreground">{selectedExample.description}</p>
            ) : null}
            <Button variant="outline" size="sm" className="h-8 w-full gap-2 text-xs" asChild>
              <Link to={`/templates/${activeTemplateId}`}>
                Open in Templates
                <ExternalLinkIcon className="size-3.5" />
              </Link>
            </Button>
          </>
        )}
      </div>
    </SidebarPanel>
  );
}
