import { ROLLS_PATH, STARRED_ROLLS_PATH } from '@shared/rolls/feed';
import { Images, LogOut, PenTool, Star } from 'lucide-react';
import { Link } from 'react-router';
import { ModeToggle } from '@/components/mode-toggle';
import { Badge } from '@/components/ui/badge';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail
} from '@/components/ui/sidebar';
import { TriangleMark, Wordmark } from './wordmark';

export type RollsSection = 'feed' | 'detail' | 'lab';

const itemClass =
  'min-h-11 min-w-11 data-active:bg-sidebar-accent data-active:shadow-[inset_2px_0_0_0_var(--brand)]';

export function RollSidebar({
  section,
  starred,
  staging
}: {
  section: RollsSection;
  starred: boolean;
  staging: boolean;
}) {
  const recent = section !== 'lab' && !starred;
  const starredActive = section !== 'lab' && starred;

  return (
    <Sidebar variant="inset" collapsible="icon">
      <RollSidebarBody section={section} recent={recent} starred={starredActive} staging={staging} />
      <SidebarRail />
    </Sidebar>
  );
}

export function RollSidebarBody({
  section,
  recent,
  starred,
  staging
}: {
  section: RollsSection;
  recent: boolean;
  starred: boolean;
  staging: boolean;
}) {
  return (
    <>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-1">
          <TriangleMark />
          <Wordmark className="group-data-[collapsible=icon]:hidden" />
          {staging ? (
            <Badge variant="secondary" className="group-data-[collapsible=icon]:hidden">
              Staging
            </Badge>
          ) : null}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Library</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={recent} tooltip="Recent" className={itemClass}>
                  <Link to={ROLLS_PATH} aria-current={recent ? 'page' : undefined}>
                    <Images />
                    <span>Recent</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={starred} tooltip="Starred" className={itemClass}>
                  <Link to={STARRED_ROLLS_PATH} aria-current={starred ? 'page' : undefined}>
                    <Star />
                    <span>Starred</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Create</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={section === 'lab'} tooltip="Lab" className={itemClass}>
                  <Link to="/lab" aria-current={section === 'lab' ? 'page' : undefined}>
                    <PenTool />
                    <span>Lab</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-2 group-data-[collapsible=icon]:justify-center">
              <ModeToggle />
            </div>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <form method="post" action="/logout">
              <SidebarMenuButton type="submit" tooltip="Sign out" className="min-h-11">
                <LogOut />
                <span>Sign out</span>
              </SidebarMenuButton>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </>
  );
}
