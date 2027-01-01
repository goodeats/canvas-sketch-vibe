import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Card, CardContent } from './card';

it.each([undefined, 'sm', 'comfortable'] as const)(
  'passes %s spacing to the card without changing its surface',
  (size) => {
    const html = renderToStaticMarkup(
      <Card variant="sunken" size={size}>
        <CardContent>Sketches</CardContent>
      </Card>
    );
    expect(html).toContain(`data-size="${size ?? 'default'}"`);
    expect(html).toContain('bg-surface-sunken');
    expect(html).toContain('px-panel');
  }
);
