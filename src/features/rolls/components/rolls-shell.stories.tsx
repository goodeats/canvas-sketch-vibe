import type { Meta, StoryObj } from '@storybook/react';
import { type ReactNode, useEffect, useRef } from 'react';
import { expect, waitFor, within } from 'storybook/test';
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

const checkAccount: NonNullable<Story['play']> = async ({ canvasElement, userEvent, args }) => {
  const page = within(canvasElement.ownerDocument.body);
  const phone = args.layout === 'phone';
  const navigation = { name: 'Navigation' };
  const openNavigation = async () => {
    await userEvent.click(await page.findByRole('button', { name: 'Open navigation' }));
    return page.findByRole('dialog', navigation);
  };
  const scope = phone ? await openNavigation() : canvasElement;
  const account = await within(scope).findByRole('button', { name: 'Account' });
  const dialog = { name: 'Account' };
  const closed = async () => {
    await waitFor(() => expect(page.queryByRole('dialog', dialog)).not.toBeInTheDocument());
    await expect(account).toHaveAttribute('aria-expanded', 'false');
    if (phone) await expect(scope).toBeVisible();
  };
  const outside = phone ? scope : within(scope).getByRole('heading', { name: 'Recent' });
  await userEvent.click(account);
  await page.findByRole('dialog', dialog);
  await expect(account).toHaveAttribute('aria-expanded', 'true');
  await userEvent.click(outside);
  await closed();

  await userEvent.click(account);
  const panel = await page.findByRole('dialog', dialog);
  const theme = within(panel).getByRole('button', { name: 'Theme' });
  await userEvent.click(theme);
  await page.findByRole('menu');
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(page.queryByRole('menu')).not.toBeInTheDocument());
  await expect(panel).toBeVisible();
  await userEvent.keyboard('{Escape}');
  await closed();
  await waitFor(() => expect(account).toHaveFocus());

  await userEvent.tab({ shift: true });
  await userEvent.tab();
  await expect(account).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  const reopened = await page.findByRole('dialog', dialog);
  await waitFor(() => expect(within(reopened).getByRole('button', { name: 'Theme' })).toHaveFocus());
  await userEvent.tab();
  await expect(within(reopened).getByRole('button', { name: 'Sign out' })).toHaveFocus();
  await userEvent.keyboard('{Escape}');
  await closed();

  await userEvent.click(account);
  const nested = await page.findByRole('dialog', dialog);
  await userEvent.click(within(nested).getByRole('button', { name: 'Theme' }));
  const choices = await page.findByRole('menu');
  await userEvent.click(within(choices).getByRole('menuitemradio', { checked: true }));
  await waitFor(() => expect(choices).not.toBeInTheDocument());
  await expect(nested).toBeVisible();

  await userEvent.click(within(nested).getByRole('button', { name: 'Theme' }));
  await page.findByRole('menu');
  // The modal dropdown disables pointer events on body. An outside press targets the document root.
  await userEvent.click(canvasElement.ownerDocument.documentElement);
  await waitFor(() => expect(page.queryByRole('menu')).not.toBeInTheDocument());
  await closed();

  if (phone) {
    await userEvent.click(within(scope).getByRole('button', { name: 'Close navigation' }));
    await waitFor(() => expect(scope).not.toBeInTheDocument());
    const sheet = await openNavigation();
    await userEvent.click(within(sheet).getByRole('link', { name: 'Home' }));
    await waitFor(() => expect(sheet).not.toBeInTheDocument());
  }
};

export const AccountMenuFunctionality: Story = { ...DesktopLight, play: checkAccount };
export const PhoneAccountMenu: Story = { ...PhoneLight, play: checkAccount };
