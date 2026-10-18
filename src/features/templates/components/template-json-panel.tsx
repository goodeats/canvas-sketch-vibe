import type { TemplateDocument } from '@shared/templates';
import { normalizeTemplateDocument } from '@shared/templates';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface TemplateJsonPanelProps {
  document: TemplateDocument;
  onApply: (document: TemplateDocument) => void;
}

export function TemplateJsonPanel({ document, onApply }: TemplateJsonPanelProps) {
  const [draft, setDraft] = useState(() => JSON.stringify(document, null, 2));
  const [error, setError] = useState<string | null>(null);

  const serialized = JSON.stringify(document, null, 2);

  const handleApply = () => {
    try {
      const parsed = JSON.parse(draft) as unknown;
      const normalized = normalizeTemplateDocument(parsed);

      if (!normalized.layers.length) {
        throw new Error('Document must include at least one layer.');
      }

      onApply(normalized);
      setError(null);
    } catch (applyError) {
      setError(applyError instanceof Error ? applyError.message : 'Invalid JSON.');
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/10 p-3">
      <div className="flex items-center justify-between gap-2">
        <Label
          htmlFor="template-json"
          className="text-xs font-medium uppercase tracking-wide text-muted-foreground"
        >
          Agent JSON
        </Label>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 text-xs"
          onClick={() => {
            setDraft(serialized);
            setError(null);
          }}
        >
          Sync from form
        </Button>
      </div>
      <Textarea
        id="template-json"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="min-h-[140px] font-mono text-[11px] leading-relaxed"
        spellCheck={false}
      />
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <Button type="button" size="sm" className="w-full" onClick={handleApply}>
        Apply JSON to form
      </Button>
    </div>
  );
}
