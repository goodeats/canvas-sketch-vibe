import type { Meta, StoryObj } from '@storybook/react';
import { expect, spyOn, userEvent, within } from 'storybook/test';
import { AccessControls } from './mcp-access';

const meta = {
  title: 'Settings/MCP access',
  component: AccessControls,
  args: { url: 'https://example.org/mcp', enabled: true }
} satisfies Meta<typeof AccessControls>;
export default meta;

export const PersonalAccess: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const token = 'test-only-placeholder';
    const request = spyOn(window, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          grant: { token, expiresAt: Date.now() + 3600000 },
          tokens: [{ name: 'Studio', id: '1', scopes: ['read'], expiresAt: Date.now() + 3600000 }]
        })
      )
      .mockResolvedValueOnce(Response.json({ tokens: [] }));
    const clipboard = spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    try {
      await userEvent.type(screen.getByLabelText('Token name'), 'Studio');
      await userEvent.click(screen.getByText('Generate token'));
      await userEvent.click(await screen.findByText('Copy token'));
      await expect(clipboard).toHaveBeenCalledWith(token);
      await expect(screen.queryByText(token)).toBeNull();
      await userEvent.click(screen.getByText('Show'));
      await expect(screen.getByText(token)).toBeVisible();
      await userEvent.click(screen.getByText('Hide'));
      await expect(screen.queryByText(token)).toBeNull();
      await userEvent.click(screen.getByText('Revoke Studio'));
      await expect(screen.queryByText('Copy token')).toBeNull();
    } finally {
      clipboard.mockRestore();
      request.mockRestore();
    }
  }
};

export const Connected: StoryObj<typeof meta> = {
  beforeEach: () => {
    const request = spyOn(window, 'fetch').mockImplementation(async (url) =>
      Response.json(
        String(url).endsWith('/apps')
          ? [{ id: 'studio', name: 'Studio', scopes: 'read edit', lastUsed: 1700000000000 }]
          : []
      )
    );
    return () => request.mockRestore();
  },
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    await expect(await screen.findByText('read · edit')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect Studio' }));
    await expect(await screen.findByText('No connected apps.')).toBeVisible();
    await expect(screen.getByText('Generate token')).toBeVisible();
  }
};
