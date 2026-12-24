import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { blankLayer, setImage } from '../lab-draft';
import { LayerImageFields } from './layer-image-fields';

function attachment(width: number, height: number, transparent = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.fillStyle = 'teal';
  context.fillRect(0, 0, width, height);
  if (transparent) context.clearRect(0, 0, width / 2, height / 2);
  const layer = blankLayer();
  setImage(layer, canvas.toDataURL());
  return layer;
}

export default {
  title: 'Lab/LayerImageFields',
  render: () => (
    <div className="grid w-80 gap-4">
      {[attachment(80, 80, true), attachment(80, 80), attachment(160, 40), attachment(40, 160)].map(
        (layer, index) => (
          <div key={layer.designs.image?.source.uri}>
            <LayerImageFields
              layer={layer}
              index={index}
              prefix={`layers.${index}`}
              issues={[]}
              edit={() => {}}
            />
          </div>
        )
      )}
    </div>
  )
} satisfies Meta;

export const Attachments: StoryObj = {
  play: async ({ canvas }) => {
    for (let number = 1; number <= 4; number++) {
      const image = canvas.getByRole('img', { name: `Layer ${number} attachment thumbnail` });
      if (!(image instanceof HTMLImageElement)) throw new Error('Expected an image');
      await image.decode();
      const style = getComputedStyle(image);
      await expect(style.objectFit).toBe('contain');
      await expect(style.backgroundImage).toContain('conic-gradient');
    }
  }
};
