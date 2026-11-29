import type { Meta, StoryObj } from '@storybook/react';
import { type ReactNode, useEffect, useRef } from 'react';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollsShell } from './rolls-shell';

function OpenDetailsOnMount({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-panel-toggle="right"]')?.click();
  }, []);
  return <div ref={ref}>{children}</div>;
}

const meta = {
  title: 'Rolls/App shell',
  component: RollsShell,
  parameters: {
    a11y: { test: 'error' },
    layout: 'fullscreen'
  },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <Story />
      </StoryDataRouter>
    )
  ]
} satisfies Meta<typeof RollsShell>;

export default meta;
type Story = StoryObj<typeof meta>;

const shellArgs = {
  section: 'feed' as const,
  starred: false,
  staging: true,
  children: <p className="p-4 text-sm">Recent</p>
};

export const DesktopLight: Story = {
  args: { ...shellArgs, layout: 'desktop', defaultOpen: true },
  globals: { theme: 'light' }
};

export const DesktopDark: Story = {
  ...DesktopLight,
  globals: { theme: 'dark' }
};

export const DesktopCollapsed: Story = {
  args: { ...shellArgs, layout: 'desktop', defaultOpen: false, defaultRightOpen: false },
  globals: { theme: 'light' }
};

export const DesktopStarred: Story = {
  args: {
    ...shellArgs,
    starred: true,
    layout: 'desktop',
    defaultOpen: true,
    children: <p className="p-4 text-sm">Starred</p>
  },
  globals: { theme: 'light' }
};

export const DesktopStarredDark: Story = {
  ...DesktopStarred,
  globals: { theme: 'dark' }
};

export const PhoneLight: Story = {
  args: { ...shellArgs, layout: 'phone', className: 'min-h-[844px] w-[390px]' },
  globals: { theme: 'light' }
};

export const PhoneDark: Story = {
  ...PhoneLight,
  globals: { theme: 'dark' }
};

const phonePanelArgs = {
  ...shellArgs,
  layout: 'phone' as const,
  className: 'min-h-[844px] w-[390px]',
  right: (
    <div className="flex flex-col gap-2 p-4">
      <p className="font-semibold text-lg">field-notes</p>
      <p className="text-muted-foreground text-sm">
        The phone details panel fills the screen and scrolls on its own.
      </p>
    </div>
  )
};

export const PhoneDetailsLight: Story = {
  args: phonePanelArgs,
  render: (args) => (
    <OpenDetailsOnMount>
      <RollsShell {...args} />
    </OpenDetailsOnMount>
  ),
  globals: { theme: 'light' }
};

export const PhoneDetailsDark: Story = {
  ...PhoneDetailsLight,
  globals: { theme: 'dark' }
};
