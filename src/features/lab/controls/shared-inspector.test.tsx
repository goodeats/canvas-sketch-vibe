import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { blankRecipe } from '../lab-draft';
import { addLayer } from '../lab-layers';
import { LayerList } from './layer-list';

function inspector(selectedKey: string, engineVersion = '2.19.0') {
  const recipe = addLayer({ ...blankRecipe(), designs: { palette: ['#abcdef', '#ffffff'] } });
  const noop = () => {};
  return renderToStaticMarkup(
    <TooltipProvider>
      <LayerList
        recipe={recipe}
        pane={null}
        pieceActive={false}
        inspector={{ selectedKey, openSections: { Palette: true } }}
        engineVersion={engineVersion}
        recipeName={null}
        layerKeys={['first', 'second']}
        hidden={[]}
        swatchHidden={[]}
        issues={[]}
        onSelectLayer={noop}
        onSectionToggle={noop}
        onLayerChange={noop}
        onSwatchHiddenChange={noop}
        onToggleHidden={noop}
        onDuplicate={noop}
        onCopyLayer={noop}
        onPasteAt={noop}
        onMove={noop}
        onDelete={noop}
        onAdd={noop}
      />
    </TooltipProvider>
  );
}
it('renders shared design editors without layer properties and gates them on older engines', () => {
  const overall = inspector('overall');
  expect(overall).toContain('Override this design on each layer');
  expect(overall).not.toContain('Layer name');
  expect(inspector('first', '2.18.0')).not.toContain('Overall');
});
it('offers override and links on an inherited palette, and reset on a local one', () => {
  const html = inspector('second');
  expect(html).toContain('Inherited from Overall');
  expect(html).toContain('Override');
  expect(html).toContain('Link palette to layer');
  expect(inspector('first')).toContain('Reset to Overall');
});
