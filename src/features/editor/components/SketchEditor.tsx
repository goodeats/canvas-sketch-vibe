import { sketchTypes } from '@shared/sketch';
import type { SketchDocument, SketchDraft, SketchEditorMode, SketchType } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { updateEditorMode, updateType } from '../model/draftUpdates';
import { SketchFormFields } from './SketchFormFields';
import { SketchScriptFields } from './SketchScriptFields';

interface SketchEditorProps {
  draft: SketchDraft;
  selectedSketch: SketchDocument | null;
  isSaving: boolean;
  isCreating: boolean;
  isDuplicating: boolean;
  isRenaming: boolean;
  onDraftChange: (draft: SketchDraft) => void;
  onSave: () => void;
  onCreate: () => void;
  onRequestDelete: () => void;
  onRequestDuplicate: () => void;
  onRequestRename: () => void;
  onReset: () => void;
}

export function SketchEditor({
  draft,
  selectedSketch,
  isSaving,
  isCreating,
  isDuplicating,
  isRenaming,
  onDraftChange,
  onSave,
  onCreate,
  onRequestDelete,
  onRequestDuplicate,
  onRequestRename,
  onReset
}: SketchEditorProps) {
  return (
    <div className="flex h-full flex-col gap-4">
      <Card className="border-border/70 bg-card/95">
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{selectedSketch ? 'Sketch Inspector' : 'Create Sketch'}</CardTitle>
                <Badge variant="outline">{selectedSketch ? `${selectedSketch.id}.json` : 'Unsaved'}</Badge>
              </div>
              <CardDescription>
                {selectedSketch
                  ? 'Changes update the live preview immediately and save back to the sketch file.'
                  : 'Configure a new sketch, preview it live, and then create the JSON file in the repo.'}
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={onReset}>Reset</Button>
              {selectedSketch ? (
                <Button variant="outline" onClick={onRequestRename} disabled={isRenaming}>
                  {isRenaming ? 'Renaming...' : 'Rename'}
                </Button>
              ) : null}
              {selectedSketch ? (
                <Button variant="outline" onClick={onRequestDuplicate} disabled={isDuplicating}>
                  {isDuplicating ? 'Duplicating...' : 'Duplicate'}
                </Button>
              ) : null}
              {selectedSketch ? (
                <Button variant="destructive" onClick={onRequestDelete}>
                  Delete
                </Button>
              ) : null}
              <Button onClick={selectedSketch ? onSave : onCreate} disabled={isSaving || isCreating}>
                {selectedSketch ? (isSaving ? 'Saving...' : 'Save Changes') : (isCreating ? 'Creating...' : 'Create Sketch')}
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      <Card className="border-border/70 bg-card/95">
        <CardHeader>
          <CardTitle>Metadata</CardTitle>
          <CardDescription>Set the sketch identity, base type, and authoring mode.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="sketch-name">Name</Label>
              <Input
                id="sketch-name"
                value={draft.name}
                onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="sketch-type">Type</Label>
              <Select
                value={draft.type}
                onValueChange={(value) => onDraftChange(updateType(draft, value as SketchType))}
              >
                <SelectTrigger id="sketch-type" className="w-full">
                  <SelectValue placeholder="Select a sketch type" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(sketchTypes).map(([type, meta]) => (
                    <SelectItem key={type} value={type}>
                      {meta.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="sketch-description">Description</Label>
            <Textarea
              id="sketch-description"
              rows={3}
              value={draft.description}
              onChange={(event) => onDraftChange({ ...draft, description: event.target.value })}
            />
          </div>

          <div className="grid gap-2">
            <Label>Editor Mode</Label>
            <Tabs
              value={draft.editorMode}
              onValueChange={(value) => onDraftChange(updateEditorMode(draft, value as SketchEditorMode))}
            >
              <TabsList>
                <TabsTrigger value="form">Form Mode</TabsTrigger>
                <TabsTrigger value="script">Script Mode</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardContent>
      </Card>

      {draft.editorMode === 'script' ? (
        <SketchScriptFields draft={draft} onDraftChange={onDraftChange} />
      ) : (
        <SketchFormFields draft={draft} onDraftChange={onDraftChange} />
      )}
    </div>
  );
}
