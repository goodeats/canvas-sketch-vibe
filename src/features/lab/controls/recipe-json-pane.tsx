import type { LabIssue } from '@shared/rolls/lab';
import { useEffect, useId, useState } from 'react';
import { Label } from '@/components/ui/label';
import { parseRecipeJson, type RecipeDraft } from '../lab-draft';

/**
 * Raw recipe editor. Valid JSON replaces the working draft; invalid JSON stays local
 * and leaves the recipe (and preview) unchanged. Seed and engine are not part of it.
 */
export function RecipeJsonPane({
  recipe,
  issues,
  onRecipe
}: {
  recipe: RecipeDraft;
  issues: LabIssue[];
  onRecipe: (recipe: RecipeDraft) => void;
}) {
  const textareaId = useId();
  const recipeJson = JSON.stringify(recipe, null, 2);
  const [text, setText] = useState(recipeJson);
  const [dirty, setDirty] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Controls keep the textarea in sync, except while it is focused with uncommitted typing.
  useEffect(() => {
    if (!dirty) setText(recipeJson);
  }, [dirty, recipeJson]);

  function commit(value: string) {
    setText(value);
    setDirty(true);
    const parsed = parseRecipeJson(value);
    if (parsed.ok) {
      setParseError(null);
      onRecipe(parsed.draft);
    } else {
      setParseError(parsed.message);
    }
  }

  return (
    <details className="flex min-w-0 flex-col gap-2 border-t pt-4" data-lab-path="recipe-json">
      <summary className="min-h-11 cursor-pointer py-3 font-medium text-sm">Recipe JSON</summary>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={textareaId} className="text-muted-foreground text-sm">
          Working recipe. Seed and engine stay in their own controls.
        </Label>
        <textarea
          id={textareaId}
          spellCheck={false}
          rows={12}
          className="min-h-48 w-full min-w-0 resize-y rounded-lg border border-input bg-background p-2.5 font-mono text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
          value={text}
          onFocus={() => setDirty(true)}
          onChange={(event) => commit(event.target.value)}
          onBlur={() => {
            if (parseError === null) setDirty(false);
          }}
        />
        {parseError ? (
          <p role="alert" className="whitespace-pre-wrap text-destructive text-sm">
            JSON error: {parseError}
          </p>
        ) : null}
        {issues.length > 0 ? (
          <ul aria-label="Recipe issues" className="flex flex-col gap-1">
            {issues.map((issue, index) => (
              <li key={`${issue.path}:${index}`} className="text-destructive text-sm">
                {issue.path ? `${issue.path}: ${issue.message}` : issue.message}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}
