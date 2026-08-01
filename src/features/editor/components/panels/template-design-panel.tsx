import { Link } from 'react-router-dom';
import { ExternalLinkIcon } from 'lucide-react';
import { TRIANGLE_TEMPLATE_EXAMPLES } from '@shared/templates';
import { resolveTemplateExampleId } from '@shared/sketch/template-selection';
import {
  DesignRowPopover,
  DesignRowSelect,
  DesignVariantFieldGroup,
  SidebarPanel
} from '@/components/sidebar';
import { Button } from '@/components/ui/button';
import { useParamBinding } from './use-param-binding';

export function TemplateDesignPanelForm() {
  const templateExampleId = useParamBinding('params', 'templateExampleId');
  const activeTemplateId = resolveTemplateExampleId(templateExampleId.value);
  const selectedExample = TRIANGLE_TEMPLATE_EXAMPLES.find((example) => example.id === activeTemplateId);

  return (
    <SidebarPanel title="Template">
      <DesignVariantFieldGroup
        className="w-full min-w-0"
        primary={(
          <DesignRowSelect
            id="sketch-template-example"
            value={activeTemplateId}
            onValueChange={templateExampleId.onChange}
            options={TRIANGLE_TEMPLATE_EXAMPLES.map((example) => ({
              value: example.id,
              label: example.name
            }))}
            placeholder="Shape template"
          />
        )}
        trailing={(
          <DesignRowPopover title="Template" inline>
            {selectedExample ? (
              <p className="text-xs leading-relaxed text-muted-foreground">{selectedExample.description}</p>
            ) : null}
            <Button variant="outline" size="sm" className="h-8 w-full gap-2 text-xs" asChild>
              <Link to={`/templates/${activeTemplateId}`}>
                Edit in Templates
                <ExternalLinkIcon className="size-3.5" />
              </Link>
            </Button>
          </DesignRowPopover>
        )}
      />
    </SidebarPanel>
  );
}
