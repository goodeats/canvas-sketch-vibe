import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT,
  TRIANGLE_TEMPLATE_EXAMPLES,
  getTemplateExampleById,
  type TemplateDocument
} from '@shared/templates';
import { WorkspaceModeSelect } from '@/components/layout/WorkspaceModeToggle';
import { SketchSidebarPanel } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-sidebar-panel';
import { SketchWorkspaceShell } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-workspace-shell';
import { TemplateDocumentPanel } from '@features/templates/components/TemplateDocumentPanel';
import { TemplateExamplesSidebar } from '@features/templates/components/TemplateExamplesSidebar';
import { TemplateJsonPanel } from '@features/templates/components/TemplateJsonPanel';
import { TemplatePreviewCanvas } from '@features/templates/components/TemplatePreviewCanvas';
import {
  TemplateInspectorHeader,
  TemplatePreviewPanel
} from '@features/templates/components/template-workspace-chrome';

const DEFAULT_PREVIEW_WIDTH_PERCENT = 50;

export function TemplateWorkspacePage() {
  const navigate = useNavigate();
  const { templateId } = useParams();

  const selectedExample = useMemo(
    () => (templateId ? getTemplateExampleById(templateId) : undefined),
    [templateId]
  );

  const [document, setDocument] = useState<TemplateDocument>(DEFAULT_TRIANGLE_TEMPLATE_DOCUMENT);
  const [previewWidthPercent, setPreviewWidthPercent] = useState(DEFAULT_PREVIEW_WIDTH_PERCENT);

  useEffect(() => {
    if (templateId && TRIANGLE_TEMPLATE_EXAMPLES.length > 0 && !selectedExample) {
      navigate('/templates', { replace: true });
    }
  }, [navigate, selectedExample, templateId]);

  useEffect(() => {
    if (selectedExample) {
      setDocument(structuredClone(selectedExample.document));
    }
  }, [selectedExample]);

  const documentTitle = selectedExample?.name ?? 'Template library';
  const previewDescription =
    selectedExample?.description ??
    'Pick a triangle example, edit draw steps on the right, or paste agent JSON.';

  const inspectorSummary = selectedExample
    ? `Triangle · size ${document.size} · inset ${document.inset.toFixed(2)} · ${document.steps.length} steps`
    : 'Select an example or build a draw-step sequence';

  return (
    <SketchWorkspaceShell
      variant="simple"
      headerTitle={documentTitle}
      headerSubtitle="Circumcircle template generator"
      previewColumnPercent={previewWidthPercent}
      sidebar={(
        <SketchSidebarPanel>
          <div className="flex h-full min-h-0 flex-col gap-5">
            <WorkspaceModeSelect />
            <div className="min-h-0 flex-1 overflow-y-auto border-t border-border/50 pt-4">
              <TemplateExamplesSidebar
                examples={TRIANGLE_TEMPLATE_EXAMPLES}
                selectedExampleId={templateId}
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
          />
        </TemplatePreviewPanel>
      )}
      inspector={(
        <div className="space-y-4">
          <TemplateInspectorHeader
            summary={inspectorSummary}
            exampleName={selectedExample?.name}
          />
          <TemplateDocumentPanel document={document} onChange={setDocument} />
          <TemplateJsonPanel document={document} onApply={setDocument} />
        </div>
      )}
    />
  );
}
