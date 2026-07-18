import { Link } from 'react-router-dom';
import type { TemplateExample } from '@shared/templates';
import { Card, CardContent } from '@/components/ui/card';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { TemplateThumbnail } from './template-thumbnail';

interface TemplateExamplesSidebarProps {
  examples: TemplateExample[];
  selectedExampleId?: string;
}

export function TemplateExamplesSidebar({
  examples,
  selectedExampleId
}: TemplateExamplesSidebarProps) {
  if (examples.length === 0) {
    return (
      <Card className="border-dashed border-border/70 bg-muted/15">
        <CardContent className="px-3 py-5 text-sm text-muted-foreground">
          No template examples yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <p className="px-0.5 text-xs text-muted-foreground tabular-nums">
        {examples.length} example{examples.length === 1 ? '' : 's'}
      </p>
      <SidebarMenu>
        {examples.map((example) => {
          const isActive = example.id === selectedExampleId;

          return (
            <SidebarMenuItem key={example.id}>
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
                  to={`/templates/${example.id}`}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex min-w-0 items-start gap-2"
                >
                  <TemplateThumbnail document={example.document} />
                  <div className="min-w-0 flex-1 overflow-hidden group-data-[collapsible=icon]:hidden">
                    <span className="truncate font-medium leading-none">{example.name}</span>
                    <span className="mt-1 block truncate text-xs font-normal text-muted-foreground">
                      {example.description}
                    </span>
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </div>
  );
}
