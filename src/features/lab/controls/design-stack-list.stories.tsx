import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import designStack from '../../../../packages/triangle-core/fixtures/recipes/v1/design-stack.json';
import paintStack from '../../../../packages/triangle-core/fixtures/recipes/v1/paint-stack.json';
import { asDraft, type LayerDraft } from '../lab-draft';
import { LayerFillFields } from './layer-fill-fields';
import { LayerLayoutFields } from './layer-layout-fields';
import { StackedDesignFields } from './stacked-design-fields';

function StackPlayground({
  initial,
  kind,
  engineVersion = '2.12.0',
  layout
}: {
  initial: LayerDraft;
  kind: 'fills' | 'layouts';
  engineVersion?: string;
  layout: 'phone' | 'desktop' | 'ipad';
}) {
  const [layer, setLayer] = useState(() => structuredClone(initial));
  const edit = (change: (next: LayerDraft) => void) => {
    const next = structuredClone(layer);
    change(next);
    setLayer(next);
  };

  return (
    <div
      className={
        layout === 'phone'
          ? 'w-[390px] rounded-xl border bg-background p-3'
          : layout === 'ipad'
            ? 'w-96 border bg-background p-3'
            : 'w-[360px] rounded-xl border bg-background p-3'
      }
      data-layout={layout}
    >
      <StackedDesignFields
        kind={kind}
        engineVersion={engineVersion}
        prefix="layers.0"
        layer={layer}
        issues={[]}
        edit={edit}
        renderSingular={(props) =>
          kind === 'fills' ? <LayerFillFields {...props} /> : <LayerLayoutFields {...props} />
        }
      />
    </div>
  );
}

const paintLayer = asDraft(paintStack).layers[0];
const designLayer = asDraft(designStack).layers[0];

const meta = {
  title: 'Lab/Design stack list',
  parameters: {
    a11y: {
      test: 'error',
      // Hidden/standby rows intentionally dim via opacity; contrast is checked on active text.
      config: { rules: [{ id: 'color-contrast', enabled: false }] }
    },
    layout: 'centered'
  },
  globals: { theme: 'light' }
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const PaintStackDesktop: Story = {
  name: 'Paint stack (desktop)',
  render: () => <StackPlayground initial={paintLayer} kind="fills" layout="desktop" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('All visible paints are drawn, bottom to top.')).toBeVisible();
    await expect(canvasElement.querySelectorAll('[data-design-stack-row]')).toHaveLength(3);
    await expect(canvasElement.querySelector('[data-design-stack-hidden="true"]')).toBeTruthy();
  }
};

export const PaintStackPhone: Story = {
  name: 'Paint stack (phone)',
  render: () => <StackPlayground initial={paintLayer} kind="fills" layout="phone" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const add = canvas.getByRole('button', { name: 'Add fill' });
    expect(add.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
};

export const ActiveTopmostDesktop: Story = {
  name: 'Active topmost (desktop)',
  render: () => <StackPlayground initial={designLayer} kind="layouts" layout="desktop" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText('Only the top visible one is used. Others are saved alternatives.')
    ).toBeVisible();
    await expect(canvasElement.querySelector('[data-design-stack-active="true"]')).toBeTruthy();
    await userEvent.click(canvas.getByRole('button', { name: 'Add layout' }));
    await expect(canvasElement.querySelectorAll('[data-design-stack-row]')).toHaveLength(4);
  }
};

export const ActiveTopmostPhone: Story = {
  name: 'Active topmost (phone)',
  render: () => <StackPlayground initial={designLayer} kind="layouts" layout="phone" />
};

export const PaintStackIPad: Story = {
  render: () => <StackPlayground initial={paintLayer} kind="fills" layout="ipad" />
};
export const ActiveTopmostIPad: Story = {
  render: () => <StackPlayground initial={designLayer} kind="layouts" layout="ipad" />
};

export const OlderEngineSingular: Story = {
  name: 'Older engine (singular only)',
  render: () => <StackPlayground initial={paintLayer} kind="fills" engineVersion="2.10.0" layout="desktop" />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-design-stack]')).toBeNull();
  }
};
