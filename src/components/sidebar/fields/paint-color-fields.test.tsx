import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  DefinedColorField,
  PaintRangeLayout,
  RangeColorFields
} from '@/components/sidebar/fields/paint-color-fields';

describe('paint color fields', () => {
  it('renders a defined color control with the shared label', () => {
    const html = renderToStaticMarkup(
      <DefinedColorField id="fill-color" value="#112233" onValueChange={() => undefined} />
    );
    expect(html).toContain('Defined color');
    expect(html).toContain('#112233');
  });

  it('stacks range from/to fields in the shared layout', () => {
    const html = renderToStaticMarkup(
      <PaintRangeLayout>
        <RangeColorFields
          fromId="from"
          toId="to"
          from="#000000"
          to="#ffffff"
          onFromChange={() => undefined}
          onToChange={() => undefined}
        />
      </PaintRangeLayout>
    );
    expect(html).toContain('From');
    expect(html).toContain('To');
    expect(html).toContain('#000000');
    expect(html).toContain('#ffffff');
  });
});
