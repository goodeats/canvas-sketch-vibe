import { reconcileSave } from '@features/sketches/hooks/use-sketch-draft';
import type { TemplateRecord } from '@shared/templates';
import { useEffect, useRef, useState } from 'react';
import { buildTemplateDraft, hasTemplateEdits, type TemplateDraft } from '../model/template-draft';

interface UseTemplateDraftOptions {
  selectedTemplate: TemplateRecord | null;
  createDraft: () => TemplateDraft;
}

/** Mount once per template (key by id). Reloads when the saved copy's `updatedAt` moves. */
export function useTemplateDraft({ selectedTemplate, createDraft }: UseTemplateDraftOptions) {
  const [baseline, setBaseline] = useState(() =>
    selectedTemplate ? buildTemplateDraft(selectedTemplate) : createDraft()
  );
  const [draft, setDraft] = useState(baseline);
  const submitted = useRef<TemplateDraft | null>(null);
  const loadedAt = useRef(selectedTemplate?.updatedAt);

  useEffect(() => {
    if (!selectedTemplate || selectedTemplate.updatedAt === loadedAt.current) {
      return;
    }
    loadedAt.current = selectedTemplate.updatedAt;
    const saved = buildTemplateDraft(selectedTemplate);
    const snapshot = submitted.current;
    submitted.current = null;
    setBaseline(saved);
    // Keep anything typed while the save was in flight.
    setDraft((current) => (snapshot ? reconcileSave(saved, snapshot, current) : saved));
  }, [selectedTemplate]);

  return {
    draft,
    updateDraft: (patch: Partial<TemplateDraft>) => setDraft((current) => ({ ...current, ...patch })),
    isDirty: hasTemplateEdits(draft, baseline),
    markSubmitted: () => {
      submitted.current = draft;
    }
  };
}
