import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';
import { SidebarProvider } from '@/components/ui/sidebar';
import {
  ToolbarExplorationBaseline,
  ToolbarExplorationWT001,
  ToolbarExplorationWT002,
  ToolbarExplorationWT003,
  ToolbarExplorationWT004,
  ToolbarExplorationWT005,
  ToolbarExplorationWT006,
  ToolbarExplorationWT007,
  ToolbarExplorationWT008,
  ToolbarExplorationWT009,
  ToolbarExplorationWT010,
  ToolbarExplorationWT011,
  ToolbarExplorationWT012,
  ToolbarExplorationWT013,
  ToolbarExplorationWT014
} from './sketch-workspace-toolbar-explorations';
import { defaultExplorationContext } from './toolbar-exploration-fixtures';

function ExplorationFrame({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider className="dark w-full text-foreground">
      <div className="w-full overflow-hidden rounded-xl border border-border/70 bg-background shadow-lg">
        {children}
      </div>
    </SidebarProvider>
  );
}

const meta = {
  title: 'Workspace/Toolbar Explorations',
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Prototypes for [workspace toolbar feedback](../../../docs/workspace-toolbar-feedback-plan.md). Compare against Baseline.'
      }
    }
  },
  decorators: [
    (Story) => (
      <ExplorationFrame>
        <Story />
      </ExplorationFrame>
    )
  ],
  args: {
    ctx: defaultExplorationContext
  }
} satisfies Meta<{ ctx: typeof defaultExplorationContext }>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Baseline: Story = {
  name: 'Baseline (shipped)',
  render: ({ ctx }) => <ToolbarExplorationBaseline ctx={ctx} />
};

export const WT001SingleRowDesktop: Story = {
  name: 'WT-001 Single row desktop',
  render: ({ ctx }) => <ToolbarExplorationWT001 ctx={ctx} />,
  parameters: { viewport: { defaultViewport: 'desktop' } }
};

export const WT002CanvasDockedViews: Story = {
  name: 'WT-002 Canvas docked views',
  render: ({ ctx }) => <ToolbarExplorationWT002 ctx={ctx} />
};

export const WT003SketchDescription: Story = {
  name: 'WT-003 Sketch description',
  render: ({ ctx }) => <ToolbarExplorationWT003 ctx={ctx} />
};

export const WT004CompactMobile: Story = {
  name: 'WT-004 Compact mobile',
  render: ({ ctx }) => <ToolbarExplorationWT004 ctx={ctx} />,
  parameters: { viewport: { defaultViewport: 'mobile1' } }
};

export const WT005SavePlacement: Story = {
  name: 'WT-005 Save placement',
  render: ({ ctx }) => <ToolbarExplorationWT005 ctx={ctx} />
};

export const WT006AppSubtitle: Story = {
  name: 'WT-006 No app subtitle',
  render: ({ ctx }) => <ToolbarExplorationWT006 ctx={ctx} />
};

export const WT007DocumentHierarchy: Story = {
  name: 'WT-007 Document hierarchy',
  render: ({ ctx }) => <ToolbarExplorationWT007 ctx={ctx} />
};

export const WT008BrandReduction: Story = {
  name: 'WT-008 Brand reduction',
  render: ({ ctx }) => <ToolbarExplorationWT008 ctx={ctx} />
};

export const WT009InspectorAnchor: Story = {
  name: 'WT-009 Inspector anchor',
  render: ({ ctx }) => <ToolbarExplorationWT009 ctx={ctx} />,
  parameters: { viewport: { defaultViewport: 'desktop' } }
};

export const WT010ProgressiveMobile: Story = {
  name: 'WT-010 Progressive mobile',
  render: ({ ctx }) => <ToolbarExplorationWT010 ctx={ctx} />,
  parameters: { viewport: { defaultViewport: 'mobile1' } }
};

export const WT011SketchFileMenu: Story = {
  name: 'WT-011 Sketch file menu',
  render: ({ ctx }) => <ToolbarExplorationWT011 ctx={ctx} />
};

export const WT012CenterStatusStrip: Story = {
  name: 'WT-012 Center status strip',
  render: ({ ctx }) => <ToolbarExplorationWT012 ctx={ctx} />,
  parameters: { viewport: { defaultViewport: 'desktop' } }
};

export const WT013TouchTargets: Story = {
  name: 'WT-013 Touch targets',
  render: ({ ctx }) => <ToolbarExplorationWT013 ctx={ctx} />,
  parameters: { viewport: { defaultViewport: 'mobile1' } }
};

export const WT014CombinedDirection: Story = {
  name: 'WT-014 Combined direction',
  render: ({ ctx }) => <ToolbarExplorationWT014 ctx={ctx} />,
  parameters: { viewport: { defaultViewport: 'desktop' } }
};

export const WT014CombinedMobile: Story = {
  name: 'WT-014 Combined mobile',
  render: ({ ctx }) => <ToolbarExplorationWT014 ctx={ctx} />,
  parameters: { viewport: { defaultViewport: 'mobile1' } }
};
