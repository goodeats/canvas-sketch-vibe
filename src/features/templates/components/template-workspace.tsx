import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
  TRIANGLE_TEMPLATE_EXAMPLES,
  getActiveTemplateLayer,
  getTemplateExampleById,
  normalizeTemplateDocument,
  type TemplateDocument
} from '@shared/templates';
import { WorkspaceModeSelect } from '@/components/layout/workspace-mode-toggle';
import { SketchSidebarPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-sidebar-panel';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';
import { TemplateDocumentPanel } from '@features/templates/components/template-document-panel';
import { TemplateExamplesSidebar } from '@features/templates/components/template-examples-sidebar';
import { TemplateJsonPanel } from '@features/templates/components/template-json-panel';
import { TemplatePreviewCanvas } from '@features/templates/components/template-preview-canvas';
import {
  TemplateInspectorHeader,
  TemplatePreviewPanel
} from '@features/templates/components/template-workspace-chrome';
import type { TemplateWorkspaceMode } from '@features/templates/model/template-workspace-mode';

const DEFAULT_PREVIEW_WIDTH_PERCENT = 50;

export interface TemplateWorkspaceProps {
  mode: TemplateWorkspaceMode;
  /** Required when `mode` is `detail`. */
  templateId?: string;
}

export function TemplateWorkspace({ mode, templateId }: TemplateWorkspaceProps) {
  const navigate = useNavigate();
  const selectedTemplateId = mode === 'detail' ? templateId : undefined;

  const selectedExample = useMemo(
    () => (selectedTemplateId ? getTemplateExampleById(selectedTemplateId) : undefined),
    [selectedTemplateId]
  );

  const [document, setDocument] = useState<TemplateDocument>(DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT);
  const [previewWidthPercent, setPreviewWidthPercent] = useState(DEFAULT_PREVIEW_WIDTH_PERCENT);
  const [highlightedStepIndex, setHighlightedStepIndex] = useState<number | null>(null);

  useEffect(() => {
    if (mode === 'detail' && selectedTemplateId && TRIANGLE_TEMPLATE_EXAMPLES.length > 0 && !selectedExample) {
      navigate('/templates', { replace: true });
    }
  }, [mode, navigate, selectedExample, selectedTemplateId]);

  useEffect(() => {
    if (selectedExample) {
      setDocument(normalizeTemplateDocument(structuredClone(selectedExample.document)));
      setHighlightedStepIndex(null);
    }
  }, [selectedExample]);

  const documentTitle = selectedExample?.name ?? 'Template library';
  const previewDescription =
    selectedExample?.description ??
    'Pick a shape example, edit draw steps on the right, or paste agent JSON.';

  const activeLayer = getActiveTemplateLayer(document);
  const inspectorSummary = selectedExample && activeLayer
    ? `${document.layers.length} layer${document.layers.length === 1 ? '' : 's'} · ${activeLayer.name} · size ${activeLayer.size} · ${activeLayer.steps.length} steps`
    : 'Select an example or build a draw-step sequence';

  return (
    <SketchWorkspaceShell
      variant="simple"
      headerTitle={documentTitle}
      headerSubtitle="Polygon, star, and bezier path templates"
      previewColumnPercent={previewWidthPercent}
      sidebar={(
        <SketchSidebarPanel>
          <div className="flex h-full min-h-0 flex-col gap-5">
            <WorkspaceModeSelect />
            <div className="min-h-0 flex-1 overflow-y-auto border-t border-border/50 pt-4">
              <TemplateExamplesSidebar
                examples={TRIANGLE_TEMPLATE_EXAMPLES}
                selectedExampleId={selectedTemplateId}
              />
            </div>
          </div>
        </SketchSidebarPanel>
      )}
      preview={(
        <TemplatePreviewPanel
          description={previewDescription}
          previewWidthPercent={previewWidthPercent}
          onPreviewWidthPercentChange={setPreviewWidthPercent}
        >
          <TemplatePreviewCanvas
            document={document}
            label={`${selectedExample?.name ?? 'Triangle'} template preview`}
            highlightedStepIndex={highlightedStepIndex}
          />
        </TemplatePreviewPanel>
      )}
      inspector={(
        <div className="space-y-4">
          <TemplateInspectorHeader
            summary={inspectorSummary}
            exampleName={selectedExample?.name}
          />
          <TemplateDocumentPanel
            document={document}
            onChange={setDocument}
            highlightedStepIndex={highlightedStepIndex}
            onHighlightedStepIndexChange={setHighlightedStepIndex}
          />
          <TemplateJsonPanel document={document} onApply={setDocument} />
        </div>
      )}
    />
  );
}
