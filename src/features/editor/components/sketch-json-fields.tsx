import { buildDraftFromSketch } from '@features/sketches/model/sketch-draft';
import {
  formatSketchSourceJson,
  parseSketchSourceJson,
  type SketchDocument,
  type SketchDraft
} from '@shared/sketch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

const APPLY_DEBOUNCE_MS = 300;

interface SketchJsonFieldsProps {
  previewSketch: SketchDocument;
}

export function SketchJsonFields({ previewSketch }: SketchJsonFieldsProps) {
  const form = useFormContext<SketchDraft>();
  const syncKey = useMemo(() => JSON.stringify(previewSketch), [previewSketch]);
  const [text, setText] = useState(() => formatSketchSourceJson(previewSketch));
  const [error, setError] = useState<string | null>(null);
  const syncedKeyRef = useRef(syncKey);
  const isDirtyRef = useRef(false);

  useEffect(() => {
    if (isDirtyRef.current) {
      return;
    }

    setText(formatSketchSourceJson(previewSketch));
    syncedKeyRef.current = syncKey;
    setError(null);
  }, [previewSketch, syncKey]);

  const applyText = useCallback(
    (nextText: string) => {
      try {
        const document = parseSketchSourceJson(nextText);
        const draft = buildDraftFromSketch(document);
        form.reset(draft);
        isDirtyRef.current = false;
        syncedKeyRef.current = JSON.stringify(document);
        setError(null);
      } catch (applyError) {
        const message = applyError instanceof Error ? applyError.message : 'Invalid sketch JSON.';
        setError(message);
      }
    },
    [form]
  );

  useEffect(() => {
    if (!isDirtyRef.current) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      applyText(text);
    }, APPLY_DEBOUNCE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [applyText, text]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sketch JSON</CardTitle>
        <CardDescription>
          Edit the full sketch document. Values are validated and normalized the same way as loading a file
          from `sketches/`.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Textarea
          className="min-h-[26rem] font-mono text-sm leading-6"
          value={text}
          spellCheck={false}
          aria-invalid={Boolean(error)}
          onChange={(event) => {
            isDirtyRef.current = true;
            setText(event.target.value);
          }}
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
