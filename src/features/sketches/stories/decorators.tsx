import type { Decorator } from '@storybook/react';
import type { CSSProperties } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { SidebarProvider } from '@/components/ui/sidebar';
import { SketchSidebarPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-sidebar-panel';

const storySidebarStyle = {
  '--sidebar-width': '17.5rem'
} as CSSProperties;

/** Left sketch list: matches app shell (SidebarProvider + panel chrome). */
export const sketchSidebarDecorator: Decorator = (Story) => (
  <MemoryRouter>
    <SidebarProvider
      defaultOpen
      className="dark text-foreground"
      style={storySidebarStyle}
    >
      <div className="h-[min(720px,90vh)] w-(--sidebar-width) overflow-hidden rounded-xl border border-border/70 bg-sidebar shadow-lg">
        <SketchSidebarPanel>
          <Story />
        </SketchSidebarPanel>
      </div>
    </SidebarProvider>
  </MemoryRouter>
);
