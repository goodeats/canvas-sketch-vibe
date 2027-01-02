import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { HistoryControls } from '@/components/workspace/history-controls';

describe('HistoryControls', () => {
  it('exposes shared undo/redo hooks for Lab and sketch headers', () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <HistoryControls
          canUndo
          canRedo={false}
          onUndo={() => undefined}
          onRedo={() => undefined}
          labMarkers
        />
      </TooltipProvider>
    );
    expect(html).toContain('data-history-undo');
    expect(html).toContain('data-history-redo');
    expect(html).toContain('data-lab-undo');
    expect(html).toContain('data-lab-redo');
    expect(html).toContain('aria-label="Undo"');
    expect(html).toContain('aria-label="Redo"');
    expect(html).toContain('disabled');
  });
});
