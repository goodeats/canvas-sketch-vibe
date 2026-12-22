import type { LabIssue } from '@shared/rolls/lab';
import { Check, Copy, Maximize2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { SectionHeader } from '@/components/ui/section-header';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { parseRecipeJson, type RecipeDraft } from '../lab-draft';

const RECIPE_COPY_FEEDBACK_MS = 1500;

const recipeActionClass = 'min-h-11 min-w-11 px-2.5 lg:pointer-fine:min-h-8 lg:pointer-fine:min-w-8';

function useCopyRecipe(text: string) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    []
  );

  function copy() {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), RECIPE_COPY_FEEDBACK_MS);
    });
  }

  return { copied, copy };
}

function RecipeJsonTextarea({
  id,
  value,
  onFocus,
  onChange,
  onBlur,
  expanded,
  dataPart
}: {
  id: string;
  value: string;
  onFocus: () => void;
  onChange: (value: string) => void;
  onBlur: () => void;
  expanded: boolean;
  dataPart: 'inline' | 'expanded';
}) {
  return (
    <textarea
      id={id}
      data-recipe-json-editor={dataPart}
      spellCheck={false}
      rows={expanded ? undefined : 12}
      className={
        expanded
          ? 'min-h-32 w-full min-w-0 flex-1 resize-none rounded-lg border border-input bg-background p-2.5 font-mono text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30'
          : 'min-h-48 w-full min-w-0 resize-y rounded-lg border border-input bg-background p-2.5 font-mono text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30'
      }
      value={value}
      onFocus={onFocus}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
    />
  );
}

function RecipeJsonMessages({ parseError, issues }: { parseError: string | null; issues: LabIssue[] }) {
  return (
    <>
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
    </>
  );
}

function CopyRecipeButton({
  copied,
  onCopy,
  className
}: {
  copied: boolean;
  onCopy: () => void;
  className?: string;
}) {
  return (
    <Button type="button" variant="outline" className={className} onClick={onCopy}>
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span>{copied ? 'Copied' : 'Copy'}</span>
    </Button>
  );
}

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
  const inlineId = useId();
  const expandedId = useId();
  const isMobile = useIsMobile();
  const recipeJson = JSON.stringify(recipe, null, 2);
  const [text, setText] = useState(recipeJson);
  const [dirty, setDirty] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const inlineCopy = useCopyRecipe(text);
  const expandedCopy = useCopyRecipe(text);

  // Controls keep both textareas in sync, except while they are focused with uncommitted typing.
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

  const blur = () => {
    if (parseError === null) setDirty(false);
  };

  const expandButton = (
    <Button type="button" variant="outline" className={recipeActionClass}>
      <Maximize2 aria-hidden="true" />
      <span>Expand</span>
    </Button>
  );

  const expandedBody = (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <Label htmlFor={expandedId} className="text-muted-foreground text-sm">
        Working recipe. Seed and engine stay in their own controls.
      </Label>
      <RecipeJsonTextarea
        id={expandedId}
        dataPart="expanded"
        expanded
        value={text}
        onFocus={() => setDirty(true)}
        onChange={commit}
        onBlur={blur}
      />
      <RecipeJsonMessages parseError={parseError} issues={issues} />
    </div>
  );

  const expandedFooterStatus = (
    <p role="status" className="mr-auto text-muted-foreground text-sm empty:sr-only">
      {expandedCopy.copied ? 'Recipe copied.' : ''}
    </p>
  );

  return (
    <section className="flex min-w-0 flex-col gap-2 border-t pt-4" data-lab-path="recipe-json">
      <SectionHeader
        title="Recipe JSON"
        className="items-center"
        actions={
          <>
            <CopyRecipeButton
              copied={inlineCopy.copied}
              onCopy={inlineCopy.copy}
              className={recipeActionClass}
            />
            {isMobile ? (
              <Sheet open={expanded} onOpenChange={setExpanded}>
                <SheetTrigger asChild>{expandButton}</SheetTrigger>
                <SheetContent
                  side="right"
                  showCloseButton={false}
                  className="inset-0 h-dvh w-screen max-w-none gap-0 border-0 p-0 data-[side=right]:inset-x-0 data-[side=right]:inset-y-0 data-[side=right]:h-dvh data-[side=right]:w-screen data-[side=right]:max-w-none data-[side=right]:border-l-0 data-[side=right]:sm:max-w-none"
                >
                  <SheetHeader className="shrink-0 border-b border-hairline pt-[max(1rem,env(safe-area-inset-top,0px))]">
                    <SheetTitle>Recipe JSON</SheetTitle>
                    <SheetDescription className="sr-only">
                      Edit or copy the working recipe JSON.
                    </SheetDescription>
                  </SheetHeader>
                  <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 pt-3">{expandedBody}</div>
                  <SheetFooter className="mt-0 flex-row items-center justify-end gap-2 border-t border-hairline pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
                    {expandedFooterStatus}
                    <CopyRecipeButton
                      copied={expandedCopy.copied}
                      onCopy={expandedCopy.copy}
                      className="min-h-11 min-w-11 px-2.5"
                    />
                    <SheetClose asChild>
                      <Button type="button" variant="outline" className="min-h-11 min-w-11 px-2.5">
                        Close
                      </Button>
                    </SheetClose>
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            ) : (
              <Dialog open={expanded} onOpenChange={setExpanded}>
                <DialogTrigger asChild>{expandButton}</DialogTrigger>
                <DialogContent
                  showCloseButton={false}
                  className="flex h-[80dvh] w-[min(90vw,56rem)] max-w-[min(90vw,56rem)] flex-col gap-3 sm:max-w-[min(90vw,56rem)]"
                >
                  <DialogHeader className="min-w-0 gap-1">
                    <DialogTitle>Recipe JSON</DialogTitle>
                    <DialogDescription className="sr-only">
                      Edit or copy the working recipe JSON.
                    </DialogDescription>
                  </DialogHeader>
                  {expandedBody}
                  <DialogFooter className="items-center sm:flex-row sm:items-center">
                    {expandedFooterStatus}
                    <CopyRecipeButton
                      copied={expandedCopy.copied}
                      onCopy={expandedCopy.copy}
                      className="min-h-11 min-w-11 px-2.5"
                    />
                    <DialogClose asChild>
                      <Button type="button" variant="outline" className="min-h-11 min-w-11 px-2.5">
                        Close
                      </Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </>
        }
      />
      <p role="status" className="text-muted-foreground text-sm empty:sr-only">
        {inlineCopy.copied ? 'Recipe copied.' : ''}
      </p>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor={inlineId} className="text-muted-foreground text-sm">
          Working recipe. Seed and engine stay in their own controls.
        </Label>
        <RecipeJsonTextarea
          id={inlineId}
          dataPart="inline"
          expanded={false}
          value={text}
          onFocus={() => setDirty(true)}
          onChange={commit}
          onBlur={blur}
        />
        <RecipeJsonMessages parseError={parseError} issues={issues} />
      </div>
    </section>
  );
}
