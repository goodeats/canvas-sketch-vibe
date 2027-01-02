import { FieldRow } from '@/components/ui/field-row';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { TemplateDraft } from '../model/template-draft';

interface TemplateDetailsFieldsProps {
  draft: TemplateDraft;
  isExample: boolean;
  onChange: (patch: Partial<TemplateDraft>) => void;
}

export function TemplateDetailsFields({ draft, isExample, onChange }: TemplateDetailsFieldsProps) {
  const isNameMissing = !draft.name.trim();

  return (
    <div className="grid gap-4 border-b border-hairline px-1 pb-4">
      {isExample ? (
        <p className="text-sm leading-6 text-muted-foreground">
          Starters stay as they are. Saving your edits makes a copy under Mine.
        </p>
      ) : null}
      <FieldRow label="Name" htmlFor="template-name">
        <Input
          id="template-name"
          value={draft.name}
          maxLength={120}
          autoComplete="off"
          aria-invalid={isNameMissing}
          aria-describedby={isNameMissing ? 'template-name-error' : undefined}
          onChange={(event) => onChange({ name: event.target.value })}
        />
        {isNameMissing ? (
          <p id="template-name-error" className="mt-1.5 text-xs text-destructive">
            Add a name to save this template.
          </p>
        ) : null}
      </FieldRow>
      <FieldRow label="Description" htmlFor="template-description">
        <Textarea
          id="template-description"
          value={draft.description}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      </FieldRow>
    </div>
  );
}
