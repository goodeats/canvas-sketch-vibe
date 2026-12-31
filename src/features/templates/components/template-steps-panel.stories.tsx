import { createTemplateLayer } from '@shared/templates';
import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { TemplateStepsPanel } from './template-steps-panel';

export default { title: 'Templates/Draw steps' } satisfies Meta;
export const Coordinates: StoryObj = {
  render: function Coordinates() {
    const [layer, setLayer] = useState(() =>
      createTemplateLayer('Path', {
        kind: 'triangle',
        size: 120,
        inset: 0.5,
        sides: 3,
        rotationDeg: 0,
        steps: [{ id: 'point', type: 'moveTo', visible: true, x: 1, y: 1 }]
      })
    );
    return <TemplateStepsPanel layer={layer} onLayerChange={setLayer} />;
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByLabelText('Step 1 settings'));
    const x = await within(document.body).findByLabelText('x');
    await userEvent.clear(x);
    await userEvent.type(x, '0.');
    await expect(x).toHaveValue('0.');
    await userEvent.type(x, '3');
    await userEvent.tab();
    await expect(x).toHaveValue('0.3');
    await userEvent.clear(x);
    await userEvent.type(x, '-');
    await expect(x).toHaveValue('-');
    await userEvent.type(x, '5');
    await userEvent.tab();
    await expect(x).toHaveValue('-5');
  }
};
