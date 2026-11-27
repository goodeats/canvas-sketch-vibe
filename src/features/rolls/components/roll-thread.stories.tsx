import type { RollThread, RollThreadNode } from '@shared/rolls/thread';
import type { Meta, StoryObj } from '@storybook/react';
import { fieldRoll, thumbnail } from '../stories/fixtures';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollDetailProvider, RollDetailStage } from './roll-detail';
import { RollThread as RollThreadPanel } from './roll-thread';
import { RollsShell } from './rolls-shell';

function node(id: string, seed: string, children: RollThreadNode[] = []): RollThreadNode {
  return {
    id,
    recipe: 'field-notes',
    revision: 1,
    seed,
    engineVersion: '1.5.0',
    parentRollId: id === 'thread-0' ? null : 'parent',
    createdAt: '2026-10-01T00:00:00.000Z',
    summary: id === 'thread-0' ? null : 'new seed',
    children
  };
}

const thread5 = node('thread-5', 'thread-5');
const thread4 = node('thread-4', 'thread-4', [thread5]);
const thread3 = node('thread-3', 'thread-3', [thread4]);
const threadSide = node('thread-side', 'thread-side');
const thread2 = node('thread-2', 'thread-2', [thread3]);
const thread1 = node('thread-1', 'thread-1', [threadSide, thread2]);
const thread0 = node('thread-0', 'thread-0', [thread1]);

const thread: RollThread = {
  rootId: 'thread-0',
  ancestors: [],
  roll: { ...thread0, children: [] },
  children: thread0.children
};

/** Mid-thread view: the ancestor trail and other branches both render as a gallery. */
const deepThread: RollThread = {
  rootId: 'thread-0',
  ancestors: [thread0, thread1, thread2],
  roll: { ...thread3, children: [] },
  children: thread3.children
};

function threadPanel(deep = false) {
  return (
    <RollThreadPanel
      thread={deep ? deepThread : thread}
      currentEngine="2.0.0"
      thumbnailSrc={() => thumbnail}
      onReroll={() => undefined}
    />
  );
}

function ThreadStory({ layout, deep = false }: { layout: 'phone' | 'desktop'; deep?: boolean }) {
  return (
    <RollDetailProvider
      roll={{ ...fieldRoll, id: deep ? 'thread-3' : 'thread-0', seed: 'thread-0', engineVersion: '1.5.0' }}
      currentEngine="2.0.0"
      backHref="/rolls"
    >
      <RollsShell
        section="detail"
        starred={false}
        staging={false}
        layout={layout}
        defaultRightOpen
        className={layout === 'phone' ? 'min-h-[844px] w-[390px]' : 'min-h-[900px]'}
        right={layout === 'desktop' ? threadPanel(deep) : undefined}
      >
        {layout === 'phone' ? threadPanel(deep) : <RollDetailStage />}
      </RollsShell>
    </RollDetailProvider>
  );
}

const meta = {
  title: 'Rolls/Thread',
  component: ThreadStory,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <Story />
      </StoryDataRouter>
    )
  ]
} satisfies Meta<typeof ThreadStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DesktopLight: Story = { args: { layout: 'desktop' }, globals: { theme: 'light' } };
export const DesktopDark: Story = { args: { layout: 'desktop' }, globals: { theme: 'dark' } };
export const PhoneLight: Story = { args: { layout: 'phone' }, globals: { theme: 'light' } };
export const PhoneDark: Story = { args: { layout: 'phone' }, globals: { theme: 'dark' } };
export const AncestorTrailLight: Story = {
  args: { layout: 'desktop', deep: true },
  globals: { theme: 'light' }
};
export const AncestorTrailDark: Story = {
  args: { layout: 'desktop', deep: true },
  globals: { theme: 'dark' }
};
