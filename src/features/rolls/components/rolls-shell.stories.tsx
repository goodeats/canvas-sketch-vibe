import type { Meta, StoryObj } from '@storybook/react';
import { type ReactNode, useEffect, useRef } from 'react';
import { AppHeaderActions, AppHeaderTitle } from '@/components/layout/app-panels';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollsShell } from './rolls-shell';

function OpenDetailsOnMount({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-panel-toggle="right"]')?.click();
  }, []);
  return <div ref={ref}>{children}</div>;
}

function FeedChrome({ title }: { title: string }) {
  return (
    <>
      <AppHeaderTitle>
        <h1 className="min-w-0 truncate font-semibold text-lg tracking-tight">{title}</h1>
      </AppHeaderTitle>
      <AppHeaderActions>
        <button type="button" className="text-muted-foreground min-h-11 px-2 text-sm">
          Search
        </button>
      </AppHeaderActions>
    </>
  );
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
  children: (
    <>
      <FeedChrome title="Recent" />
      <p className="p-4 text-sm">Recent</p>
    </>
  )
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

export const DesktopLabInspector: Story = {
  args: {
    section: 'lab',
    starred: false,
    staging: true,
    layout: 'desktop',
    defaultOpen: false,
    defaultRightOpen: true,
    right: (
      <section className="flex flex-col gap-2 p-4">
        <h2 className="text-sm font-medium">Lab controls</h2>
        <p className="text-muted-foreground text-sm">Single right inspector for /lab.</p>
      </section>
    ),
    children: (
      <>
        <AppHeaderTitle>
          <h1 className="min-w-0 truncate font-semibold text-lg tracking-tight">Lab</h1>
        </AppHeaderTitle>
        <p className="p-4 text-sm">Canvas</p>
      </>
    )
  },
  globals: { theme: 'light' }
};

export const DesktopStarred: Story = {
  args: {
    ...shellArgs,
    starred: true,
    layout: 'desktop',
    defaultOpen: true,
    children: (
      <>
        <FeedChrome title="Starred" />
        <p className="p-4 text-sm">Starred</p>
      </>
    )
  },
  globals: { theme: 'light' }
};

export const DesktopHome: Story = {
  args: {
    section: 'home',
    starred: false,
    staging: true,
    layout: 'desktop',
    defaultOpen: true,
    children: (
      <>
        <AppHeaderTitle>
          <h1 className="min-w-0 truncate font-semibold text-lg tracking-tight">Home</h1>
        </AppHeaderTitle>
        <p className="p-4 text-sm">Home dashboard</p>
      </>
    )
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

// Test for account menu functionality
export const AccountMenuFunctionality: Story = {
  args: { 
    ...shellArgs, 
    layout: 'desktop',
    defaultOpen: true,
    children: (
      <>
        <FeedChrome title="Recent" />
        <p className="p-4 text-sm">Recent</p>
      </>
    )
  },
  play: async ({ canvasElement }) => {
    // Find the account button and click it to open the popover
    const accountButton = canvasElement.querySelector('[aria-label="Account"]');
    if (!accountButton) {
      throw new Error('Account button not found');
    }
    
    // Click the account button to open the popover
    accountButton.click();
    
    // Wait for the popover to be visible
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Check that the popover is now expanded
    const popover = canvasElement.querySelector('[data-slot="popover-content"]');
    if (!popover || popover.getAttribute('aria-hidden') === 'true') {
      throw new Error('Popover content not visible after clicking account button');
    }
    
    // Press Escape key - should close the popover and return focus to the button
    const event = new KeyboardEvent('keydown', { key: 'Escape' });
    document.dispatchEvent(event);
    
    // Wait for closing animation
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Check that the popover is now closed
    const closedPopover = canvasElement.querySelector('[data-slot="popover-content"]');
    if (closedPopover && closedPopover.getAttribute('aria-hidden') !== 'true') {
      throw new Error('Popover should be closed after pressing Escape');
    }
    
    // Verify focus is back on the account button
    await new Promise(resolve => setTimeout(resolve, 100));
    const focusedElement = document.activeElement;
    if (focusedElement !== accountButton) {
      throw new Error('Focus should return to account button after closing popover');
    }
  },
  globals: { theme: 'light' }
};
