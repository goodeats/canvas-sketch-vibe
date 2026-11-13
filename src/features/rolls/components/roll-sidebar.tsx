import type { RollView } from '@shared/rolls/feed';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail
} from '@/components/ui/sidebar';

export type RollsSection = 'feed' | 'detail' | 'lab';

export function RollSidebar({
  section,
  view,
  staging
}: {
  section: RollsSection;
  view: RollView;
  staging: boolean;
}) {
  const recent = section === 'feed' && view === 'recent';
  const starred = section === 'feed' && view === 'starred';

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1">
          <span className="text-base font-semibold tracking-tight">Traingles</span>
          {staging ? <Badge variant="secondary">Staging</Badge> : null}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Rolls</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={recent} className="min-h-11">
                  <Link to="/rolls" aria-current={recent ? 'page' : undefined}>
                    Recent
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={starred} className="min-h-11">
                  <Link to="/rolls?view=starred" aria-current={starred ? 'page' : undefined}>
                    Starred
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Canvas</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={section === 'lab'} className="min-h-11">
                  <Link to="/lab" aria-current={section === 'lab' ? 'page' : undefined}>
                    Lab
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
