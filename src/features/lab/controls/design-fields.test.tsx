import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import recipe from '../../../../packages/triangle-core/fixtures/recipes/v1/placement-retry-subject.json';
import { asDraft } from '../lab-draft';
import type { LayerGroupProps } from './layer-group-props';
import { LayerPlacementFields } from './layer-placement-fields';
import { LayerRotateDesignFields } from './layer-rotate-fields';

function fields(): LayerGroupProps {
  const layer = asDraft(recipe).layers[0];
  return { layer, prefix: 'layers.0', edit: (change) => change(layer), issues: [] };
}
it('renders numeric and compass angles, list errors and a minimum of one row', () => {
  const props = fields();
  props.layer.designs.rotate = { basis: 'values-loop-reverse', values: [45, 'SW'] };
  props.issues.push({ path: 'layers.0.designs.rotate.values', message: 'Invalid list' });
  const html = renderToStaticMarkup(<LayerRotateDesignFields {...props} />);
  expect(html).toContain('Cycle list (reverse)');
  expect(html).toContain('value="45"');
  expect(html).toContain('value="SW"');
  expect(html).toContain('Invalid list');
  props.layer.designs.rotate.values = [225];
  expect(renderToStaticMarkup(<LayerRotateDesignFields {...props} />)).toMatch(
    /<button[^>]*disabled[^>]*Remove angle 1/
  );
});
it('shows stored retry and color settings, and hides attempts for a channel skip rule', () => {
  const props = fields();
  const html = renderToStaticMarkup(<LayerPlacementFields {...props} />);
  expect(html).toContain('Max attempts');
  expect(html).toContain('value="0.02"');
  props.layer.designs.placement = {
    action: 'skip',
    when: {
      match: { type: 'channel', channel: 'hsl-h', min: 330, max: 30 },
      alpha: { min: 128, max: 255 },
      invert: true
    }
  };
  const skip = renderToStaticMarkup(<LayerPlacementFields {...props} />);
  expect(skip).not.toContain('Max attempts');
  expect(skip).toContain('value="330"');
  expect(skip).toContain('value="128"');
  expect(skip).toContain('Invert condition');
});
