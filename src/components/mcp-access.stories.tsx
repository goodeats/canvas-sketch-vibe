import type { Meta, StoryObj } from '@storybook/react';
import { expect, spyOn, userEvent, within } from 'storybook/test';
import { AccessControls } from './mcp-access';

const meta = {
  title: 'Settings/MCP access',
  component: AccessControls,
  args: { url: 'https://example.org/mcp', enabled: true }
} satisfies Meta<typeof AccessControls>;
export default meta;

export const TemporaryAccess: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const screen = within(canvasElement);
    const token = 'test-only-placeholder';
    const request = spyOn(window, 'fetch').mockResolvedValue(
      Response.json({ token, expiresAt: Date.now() + 3600000 })
    );
    const clipboard = spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    try {
      await userEvent.click(screen.getByText('Generate token'));
      await userEvent.click(await screen.findByText('Copy token'));
      await expect(clipboard).toHaveBeenCalledWith(token);
      await expect(screen.queryByText(token)).toBeNull();
      await userEvent.click(screen.getByText('Show'));
      await expect(screen.getByText(token)).toBeVisible();
      await userEvent.click(screen.getByText('Hide'));
      await expect(screen.queryByText(token)).toBeNull();
      await userEvent.click(screen.getByText('Revoke'));
      await expect(screen.queryByText('Copy token')).toBeNull();
    } finally {
      clipboard.mockRestore();
      request.mockRestore();
    }
  }
};
