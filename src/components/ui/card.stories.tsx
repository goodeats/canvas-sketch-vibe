import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { Card, CardContent, CardFooter, CardHeader } from './card';

export default { title: 'UI/Card', component: Card } satisfies Meta<typeof Card>;

export const Sizes: StoryObj<typeof Card> = {
  render: () => (
    <div className="grid gap-section p-page sm:grid-cols-3">
      {(['sm', 'default', 'comfortable'] as const).map((size) => (
        <Card key={size} size={size}>
          <CardHeader>{size}</CardHeader>
          <CardContent>Mountain sketches</CardContent>
          <CardFooter>12 sketches</CardFooter>
        </Card>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const cards = canvasElement.querySelectorAll('[data-slot="card"]');
    await expect(cards).toHaveLength(3);
    for (const [index, card] of cards.entries()) {
      const inset = `${rem * [0.75, 1, 1.25][index]}px`;
      await expect(getComputedStyle(card).gap).toBe(inset);
      for (const slot of card.children) await expect(getComputedStyle(slot).paddingLeft).toBe(inset);
    }
  }
};
