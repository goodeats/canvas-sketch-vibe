import { parseTemplateDocument, type TemplateDocument } from '@shared/templates';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface TemplateJsonPanelProps {
  document: TemplateDocument;
  onApply: (document: TemplateDocument) => void;
}

export function TemplateJsonPanel({ document, onApply }: TemplateJsonPanelProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setDraft(null);
    setError(null);
  };

  const handleApply = () => {
    if (draft === null) {
      return;
    }
    try {
      onApply(parseTemplateDocument(JSON.parse(draft)));
      reset();
    } catch (applyError) {
      setError(
        applyError instanceof SyntaxError
          ? 'This is not valid JSON. Check for a missing comma, quote or bracket.'
          : applyError instanceof Error
            ? applyError.message
            : 'This JSON does not describe a template.'
      );
    }
  };

  return (
    <div className="grid gap-2 border-t border-hairline px-1 pt-4">
      <Label htmlFor="template-json" className="text-label">
        Shape JSON
      </Label>
      <Textarea
        id="template-json"
        value={draft ?? JSON.stringify(document, null, 2)}
        onChange={(event) => setDraft(event.target.value)}
        className="field-sizing-fixed h-40 font-mono leading-relaxed md:text-xs"
        spellCheck={false}
        aria-invalid={error !== null}
        aria-describedby={error ? 'template-json-error' : undefined}
      />
      {error ? (
        <p id="template-json-error" role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" disabled={draft === null} onClick={handleApply}>
          Apply JSON
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={draft === null} onClick={reset}>
          Undo JSON edits
        </Button>
      </div>
    </div>
  );
}
