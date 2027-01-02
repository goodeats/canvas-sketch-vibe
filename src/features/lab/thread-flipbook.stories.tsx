import type { Meta, StoryObj } from '@storybook/react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { ThreadFlipbook } from './thread-flipbook';

const frames = [
  { id: 'a', seed: 'alpha', canvasWidth: 320, canvasHeight: 320 },
  { id: 'b', seed: 'beta', canvasWidth: 320, canvasHeight: 320 },
  { id: 'c', seed: 'gamma', canvasWidth: 320, canvasHeight: 320 }
];

function stubSrc(frame: (typeof frames)[number]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${frame.canvasWidth}" height="${frame.canvasHeight}"><rect width="100%" height="100%" fill="#0f766e"/><text x="50%" y="50%" fill="#ecfdf5" font-size="32" text-anchor="middle" dominant-baseline="middle">${frame.seed}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export default {
  title: 'Lab/Thread flipbook',
  component: ThreadFlipbook,
  parameters: {
    layout: 'fullscreen',
    a11y: { test: 'error' }
  },
  args: {
    frames,
    title: 'Tess layers',
    autoPlay: false,
    onClose: fn(),
    imageSrc: stubSrc
  },
  decorators: [
    (Story) => (
      <div className="flex h-[640px] w-full max-w-[1200px] bg-background">
        <Story />
      </div>
    )
  ]
} satisfies Meta<typeof ThreadFlipbook>;

type Story = StoryObj<typeof ThreadFlipbook>;

export const DesktopControlsAlongside: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Tess layers flipbook' })).toBeVisible();
    const fps = canvas.getByLabelText('Frames per second');
    await expect(fps).toHaveValue('4');
    for (const option of ['2', '4', '6', '8', '12', '24']) {
      await expect(
        within(fps as HTMLSelectElement).getByRole('option', { name: option })
      ).toBeInTheDocument();
    }
    await expect(canvas.getByRole('button', { name: 'Play' })).toBeVisible();
    await expect(canvas.getByRole('slider', { name: 'Frame' })).toBeVisible();
    await expect(canvas.getByLabelText('Loop')).toBeVisible();
    await expect(canvas.getByLabelText('Ping-pong')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect(args.onClose).toHaveBeenCalled();
  }
};

export const ContinuousMotionDefault: Story = {
  args: { continuousMotion: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('Frames per second')).toHaveValue('12');
  }
};

export const PhoneWidth: Story = {
  decorators: [
    (Story) => (
      <div className="flex h-[844px] w-[375px] bg-background">
        <Story />
      </div>
    )
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Tess layers flipbook' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Play' })).toBeVisible();
    await expect(canvas.getByLabelText('Frames per second')).toBeVisible();
    await expect(canvas.getByLabelText('Smooth motion')).toBeVisible();
  }
};

export const OneFrameAddFrame: Story = {
  args: {
    frames: frames.slice(0, 1),
    onAddFrame: fn()
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/One frame so far/)).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Add frame' }));
    await expect(args.onAddFrame).toHaveBeenCalled();
  }
};
