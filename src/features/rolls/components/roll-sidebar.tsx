import { BATCHES_PATH } from '@shared/rolls/batches';
import { ROLLS_PATH, STARRED_ROLLS_PATH } from '@shared/rolls/feed';
import { SAVED_DESIGNS_PATH } from '@shared/saved-designs';
import {
  BookOpen,
  FilePen,
  FlaskConical,
  GraduationCap,
  Grid2X2,
  Home,
  Images,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Link2,
  Megaphone,
  Package,
  Palette,
  PenTool,
  Sparkles,
  Star,
  SwatchBook
} from 'lucide-react';
import { Link } from 'react-router';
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
import { SidebarAccountMenu } from './sidebar-account-menu';
import { TriangleMark, Wordmark } from './wordmark';

export type RollsSection =
  | 'home'
  | 'batches'
  | 'feed'
  | 'detail'
  | 'lab'
  | 'sketches'
  | 'prompts'
  | 'templates'
  | 'mcp'
  | 'docs'
  | 'guides'
  | 'studio'
  | 'artworks'
  | 'shares'
  | 'collections'
  | 'offers'
  | 'publications'
  | 'campaigns'
  | 'saved-designs';

const itemClass =
  'min-h-11 min-w-11 group-data-[collapsible=icon]:[&>span]:sr-only data-active:bg-sidebar-accent data-active:shadow-[inset_2px_0_0_0_var(--brand)]';

export function RollSidebar({
  section,
  starred,
  staging
}: {
  section: RollsSection;
  starred: boolean;
  staging: boolean;
}) {
  const recent = (section === 'feed' || section === 'detail') && !starred;
  const starredActive = (section === 'feed' || section === 'detail') && starred;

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
  staging,
  owner = false
}: {
  section: RollsSection;
  recent: boolean;
  starred: boolean;
  owner?: boolean;
  staging: boolean;
}) {
  return (
    <>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-1">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <TriangleMark />
            <Wordmark className="group-data-[collapsible=icon]:hidden" />
            <span className="sr-only"> home</span>
          </Link>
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
                <SidebarMenuButton asChild isActive={section === 'home'} tooltip="Home" className={itemClass}>
                  <Link to="/" aria-current={section === 'home' ? 'page' : undefined}>
                    <Home />
                    <span>Home</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={recent} tooltip="Recent" className={itemClass}>
                  <Link to={ROLLS_PATH} aria-current={recent ? 'page' : undefined}>
                    <Images />
                    <span>Recent</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'batches'}
                  tooltip="Batches"
                  className={itemClass}
                >
                  <Link to={BATCHES_PATH} aria-current={section === 'batches' ? 'page' : undefined}>
                    <Grid2X2 />
                    <span>Batches</span>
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
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'shares'}
                  tooltip="Shared"
                  className={itemClass}
                >
                  <Link to="/shares" aria-current={section === 'shares' ? 'page' : undefined}>
                    <Link2 />
                    <span>Shared</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'saved-designs'}
                  tooltip="Saved designs"
                  className={itemClass}
                >
                  <Link
                    to={SAVED_DESIGNS_PATH}
                    aria-current={section === 'saved-designs' ? 'page' : undefined}
                  >
                    <SwatchBook />
                    <span>Saved designs</span>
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
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'sketches'}
                  tooltip="Sketch editor"
                  className={itemClass}
                >
                  <Link to="/new" aria-current={section === 'sketches' ? 'page' : undefined}>
                    <FilePen />
                    <span>Sketch editor</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'prompts'}
                  tooltip="Prompts"
                  className={itemClass}
                >
                  <Link to="/prompts" aria-current={section === 'prompts' ? 'page' : undefined}>
                    <Sparkles />
                    <span>Prompts</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'templates'}
                  tooltip="Templates"
                  className={itemClass}
                >
                  <Link to="/templates" aria-current={section === 'templates' ? 'page' : undefined}>
                    <LayoutTemplate />
                    <span>Templates</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Studio</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'studio'}
                  tooltip="Studio"
                  className={itemClass}
                >
                  <Link to="/dashboard" aria-current={section === 'studio' ? 'page' : undefined}>
                    <LayoutDashboard />
                    <span>Studio</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'artworks'}
                  tooltip="Artworks"
                  className={itemClass}
                >
                  <Link to="/artworks" aria-current={section === 'artworks' ? 'page' : undefined}>
                    <Palette />
                    <span>Artworks</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'collections'}
                  tooltip="Collections"
                  className={itemClass}
                >
                  <Link to="/collections" aria-current={section === 'collections' ? 'page' : undefined}>
                    <Layers />
                    <span>Collections</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'offers'}
                  tooltip="Offers"
                  className={itemClass}
                >
                  <Link to="/offers" aria-current={section === 'offers' ? 'page' : undefined}>
                    <Package />
                    <span>Offers</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'publications'}
                  tooltip="Publications"
                  className={itemClass}
                >
                  <Link to="/publications" aria-current={section === 'publications' ? 'page' : undefined}>
                    <Megaphone />
                    <span>Publications</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'campaigns'}
                  tooltip="Campaigns"
                  className={itemClass}
                >
                  <Link to="/campaigns" aria-current={section === 'campaigns' ? 'page' : undefined}>
                    <FlaskConical />
                    <span>Campaigns</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Learn</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {owner ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={section === 'mcp'}
                    tooltip="MCP access"
                    className={itemClass}
                  >
                    <Link to="/settings/mcp">
                      <Link2 />
                      <span>MCP access</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={section === 'docs'} tooltip="Docs" className={itemClass}>
                  <Link to="/docs" aria-current={section === 'docs' ? 'page' : undefined}>
                    <BookOpen />
                    <span>Docs</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'guides'}
                  tooltip="Guides"
                  className={itemClass}
                >
                  <Link to="/guides" aria-current={section === 'guides' ? 'page' : undefined}>
                    <GraduationCap />
                    <span>Guides</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="lg:hidden">
          <SidebarGroupLabel>More</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'sketches'}
                  tooltip="Sketch editor"
                  className={itemClass}
                >
                  <Link to="/new" aria-current={section === 'sketches' ? 'page' : undefined}>
                    <FilePen />
                    <span>Sketch editor</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'prompts'}
                  tooltip="Prompts"
                  className={itemClass}
                >
                  <Link to="/prompts" aria-current={section === 'prompts' ? 'page' : undefined}>
                    <Sparkles />
                    <span>Prompts</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'templates'}
                  tooltip="Templates"
                  className={itemClass}
                >
                  <Link to="/templates" aria-current={section === 'templates' ? 'page' : undefined}>
                    <LayoutTemplate />
                    <span>Templates</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'artworks'}
                  tooltip="Artworks"
                  className={itemClass}
                >
                  <Link to="/artworks" aria-current={section === 'artworks' ? 'page' : undefined}>
                    <Palette />
                    <span>Artworks</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'collections'}
                  tooltip="Collections"
                  className={itemClass}
                >
                  <Link to="/collections" aria-current={section === 'collections' ? 'page' : undefined}>
                    <Layers />
                    <span>Collections</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'offers'}
                  tooltip="Offers"
                  className={itemClass}
                >
                  <Link to="/offers" aria-current={section === 'offers' ? 'page' : undefined}>
                    <Package />
                    <span>Offers</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'publications'}
                  tooltip="Publications"
                  className={itemClass}
                >
                  <Link to="/publications" aria-current={section === 'publications' ? 'page' : undefined}>
                    <Megaphone />
                    <span>Publications</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'campaigns'}
                  tooltip="Campaigns"
                  className={itemClass}
                >
                  <Link to="/campaigns" aria-current={section === 'campaigns' ? 'page' : undefined}>
                    <FlaskConical />
                    <span>Campaigns</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={section === 'saved-designs'}
                  tooltip="Saved designs"
                  className={itemClass}
                >
                  <Link
                    to={SAVED_DESIGNS_PATH}
                    aria-current={section === 'saved-designs' ? 'page' : undefined}
                  >
                    <SwatchBook />
                    <span>Saved designs</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-1">
        <SidebarMenu>
          <SidebarAccountMenu />
        </SidebarMenu>
      </SidebarFooter>
    </>
  );
}
