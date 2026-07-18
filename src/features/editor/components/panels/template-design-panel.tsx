import { Link } from 'react-router-dom';
import { ExternalLinkIcon } from 'lucide-react';
import { TRIANGLE_TEMPLATE_EXAMPLES } from '@shared/templates';
import { resolveTemplateExampleId } from '@shared/sketch/template-selection';
import { SidebarPanel, SidebarSelectField } from '@/components/sidebar';
import { Button } from '@/components/ui/button';
import { useParamBinding } from './use-param-binding';

export function TemplateDesignPanelForm() {
  const templateExampleId = useParamBinding('params', 'templateExampleId');
  const activeTemplateId = resolveTemplateExampleId(templateExampleId.value);
  const selectedExample = TRIANGLE_TEMPLATE_EXAMPLES.find((example) => example.id === activeTemplateId);

  return (
    <SidebarPanel title="Template">
      <div className="space-y-3 px-2 pb-2">
        <SidebarSelectField
          id="sketch-template-example"
          label="Shape template"
          value={activeTemplateId}
          onValueChange={templateExampleId.onChange}
          options={TRIANGLE_TEMPLATE_EXAMPLES.map((example) => ({
            value: example.id,
            label: example.name
          }))}
        />
        {selectedExample ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{selectedExample.description}</p>
        ) : null}
        <Button variant="outline" size="sm" className="h-8 w-full gap-2 text-xs" asChild>
          <Link to={`/templates/${activeTemplateId}`}>
            Edit in Templates
            <ExternalLinkIcon className="size-3.5" />
          </Link>
        </Button>
      </div>
    </SidebarPanel>
  );
}
