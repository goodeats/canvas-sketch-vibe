import type { Decorator } from '@storybook/react';

/** Constrains stories to inspector sidebar width with app dark theme. */
export const sidebarDecorator: Decorator = (Story) => (
  <div className="dark w-[320px] rounded-xl bg-background p-3 text-foreground shadow-lg">
    <Story />
  </div>
);

/** Wraps a single panel inside the stacked card chrome. */
export const panelStackDecorator: Decorator = (Story) => (
  <div className="dark w-[320px] rounded-xl bg-background p-3 text-foreground shadow-lg">
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card/95">
      <Story />
    </div>
  </div>
);
