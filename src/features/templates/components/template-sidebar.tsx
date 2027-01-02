import { isExampleTemplate, type TemplateRecord } from '@shared/templates';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { TabbedSidebar, TabbedSidebarPanel } from '@/components/layout/tabbed-sidebar';
import { Button } from '@/components/ui/button';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { TemplateThumbnail } from './template-thumbnail';

interface TemplateSidebarProps {
  templates: TemplateRecord[];
  selectedTemplateId?: string;
}

const MY_TEMPLATES_TAB = 'my-templates';
const STARTER_TEMPLATES_TAB = 'starter-templates';

function TemplateList({
  templates,
  selectedTemplateId,
  empty
}: TemplateSidebarProps & { empty?: ReactNode }) {
  if (templates.length === 0) {
    return empty;
  }

  return (
    <SidebarMenu>
      {templates.map((template) => {
        const isActive = template.id === selectedTemplateId;

        return (
          <SidebarMenuItem key={template.id}>
            <SidebarMenuButton
              asChild
              isActive={isActive}
              size="lg"
              className={cn(
                'h-auto rounded-none py-2',
                isActive && 'border-l-2 border-l-primary bg-primary/10 data-active:bg-primary/10'
              )}
            >
              <Link
                to={`/templates/${template.id}`}
                aria-current={isActive ? 'page' : undefined}
                className="flex min-w-0 items-center gap-2.5"
              >
                <TemplateThumbnail document={template.document} className="size-10" />
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="truncate font-medium leading-tight">{template.name}</span>
                  {template.description ? (
                    <span className="truncate text-xs font-normal text-muted-foreground">
                      {template.description}
                    </span>
                  ) : null}
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

export function TemplateSidebar({ templates, selectedTemplateId }: TemplateSidebarProps) {
  const starters = templates.filter(isExampleTemplate);
  const mine = templates.filter((template) => !isExampleTemplate(template));
  const showStartersFirst =
    mine.length === 0 || starters.some((template) => template.id === selectedTemplateId);

  return (
    <TabbedSidebar
      defaultValue={showStartersFirst ? STARTER_TEMPLATES_TAB : MY_TEMPLATES_TAB}
      header={
        <div className="flex shrink-0 items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight">Templates</h2>
          <Button size="sm" className="shrink-0" asChild>
            <Link to="/templates/new">New</Link>
          </Button>
        </div>
      }
      className="gap-3"
      tabs={[
        { value: MY_TEMPLATES_TAB, label: 'Mine', count: mine.length },
        { value: STARTER_TEMPLATES_TAB, label: 'Starters', count: starters.length }
      ]}
    >
      <TabbedSidebarPanel value={MY_TEMPLATES_TAB}>
        <TemplateList
          templates={mine}
          selectedTemplateId={selectedTemplateId}
          empty={
            <p className="px-1 text-sm leading-relaxed text-muted-foreground">
              No templates yet. Create one, or duplicate a starter.
            </p>
          }
        />
      </TabbedSidebarPanel>
      <TabbedSidebarPanel value={STARTER_TEMPLATES_TAB}>
        <TemplateList templates={starters} selectedTemplateId={selectedTemplateId} />
      </TabbedSidebarPanel>
    </TabbedSidebar>
  );
}
