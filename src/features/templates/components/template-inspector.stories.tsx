import { getTemplateExampleById, normalizeTemplateDocument, type TemplateDocument } from '@shared/templates';
import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { SidebarPanelStack } from '@/components/sidebar';
import { panelStackDecorator } from '@/components/sidebar/stories/decorators';
import { TemplateDocumentPanel } from './template-document-panel';

const triangleOnSquare = getTemplateExampleById('triangle-on-square');

const meta = {
  title: 'Templates/Inspector',
  decorators: [panelStackDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const TriangleOnSquare: Story = {
  name: 'Triangle on square (layers + path)',
  render: function Render() {
    const [document, setDocument] = useState<TemplateDocument>(() =>
      normalizeTemplateDocument(
        structuredClone(triangleOnSquare?.document ?? { layers: [], activeLayerId: '' })
      )
    );
    const [highlightedStepIndex, setHighlightedStepIndex] = useState<number | null>(null);

    return (
      <SidebarPanelStack>
        <TemplateDocumentPanel
          document={document}
          onChange={setDocument}
          highlightedStepIndex={highlightedStepIndex}
          onHighlightedStepIndexChange={setHighlightedStepIndex}
        />
      </SidebarPanelStack>
    );
  }
};
