import { useMemo } from 'react';
import {
  buildDefaultScript,
  getDefaultSketchParams,
  placementModes,
  sketchTypes
} from '../../shared/sketch';
import type {
  PlacementMode,
  SketchDocument,
  SketchDraft,
  SketchEditorMode,
  SketchParams,
  SketchType
} from '../../shared/sketch';

type NumericParamKey = {
  [Key in keyof SketchParams]: SketchParams[Key] extends number ? Key : never;
}[keyof SketchParams];

type StringParamKey = {
  [Key in keyof SketchParams]: SketchParams[Key] extends string ? Key : never;
}[keyof SketchParams];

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
  onDelete: () => void;
  onDuplicate: () => void;
  onRename: () => void;
  onReset: () => void;
}

function updateNumberParam(
  draft: SketchDraft,
  key: NumericParamKey,
  value: string
): SketchDraft {
  return {
    ...draft,
    params: {
      ...draft.params,
      [key]: Number(value)
    }
  };
}

function updateStringParam(
  draft: SketchDraft,
  key: StringParamKey,
  value: string
): SketchDraft {
  return {
    ...draft,
    params: {
      ...draft.params,
      [key]: value
    }
  };
}

function updatePalette(draft: SketchDraft, value: string): SketchDraft {
  return {
    ...draft,
    params: {
      ...draft.params,
      palette: value
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
    }
  };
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
  onDelete,
  onDuplicate,
  onRename,
  onReset
}: SketchEditorProps) {
  const paletteValue = useMemo(() => draft.params.palette.join(', '), [draft.params.palette]);

  const updateType = (type: SketchType) => {
    onDraftChange({
      ...draft,
      type,
      script: buildDefaultScript(type),
      params: getDefaultSketchParams(type)
    });
  };

  const updateEditorMode = (editorMode: SketchEditorMode) => {
    onDraftChange({
      ...draft,
      editorMode,
      script: draft.script || buildDefaultScript(draft.type)
    });
  };

  return (
    <section className="editor-panel">
      <div className="panel-header">
        <div>
          <h2>{selectedSketch ? 'Sketch Inspector' : 'Create Sketch'}</h2>
          <p>
            {selectedSketch
              ? `Editing ${selectedSketch.id}. Changes preview immediately and save back to the repo.`
              : 'Create a new sketch file in the repo from one of the built-in sketch types.'}
          </p>
        </div>
        <div className="button-row">
          <button className="button ghost" type="button" onClick={onReset}>
            Reset
          </button>
          {selectedSketch ? (
            <button
              className="button ghost"
              type="button"
              onClick={onRename}
              disabled={isRenaming}
            >
              {isRenaming ? 'Renaming...' : 'Rename'}
            </button>
          ) : null}
          {selectedSketch ? (
            <button
              className="button ghost"
              type="button"
              onClick={onDuplicate}
              disabled={isDuplicating}
            >
              {isDuplicating ? 'Duplicating...' : 'Duplicate'}
            </button>
          ) : null}
          {selectedSketch ? (
            <button className="button danger" type="button" onClick={onDelete}>
              Delete
            </button>
          ) : null}
          <button
            className="button primary"
            type="button"
            onClick={selectedSketch ? onSave : onCreate}
            disabled={isSaving || isCreating}
          >
            {selectedSketch ? (isSaving ? 'Saving...' : 'Save Changes') : (isCreating ? 'Creating...' : 'Create Sketch')}
          </button>
        </div>
      </div>

      <div className="field-grid">
        <label className="field">
          <span>Name</span>
          <input
            value={draft.name}
            onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
          />
        </label>

        <label className="field">
          <span>Type</span>
          <select
            value={draft.type}
            onChange={(event) => updateType(event.target.value as SketchType)}
          >
            {Object.entries(sketchTypes).map(([type, meta]) => (
              <option key={type} value={type}>
                {meta.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Editor Mode</span>
          <select
            value={draft.editorMode}
            onChange={(event) => updateEditorMode(event.target.value as SketchEditorMode)}
          >
            <option value="form">Form</option>
            <option value="script">Script</option>
          </select>
        </label>

        <label className="field field-wide">
          <span>Description</span>
          <textarea
            rows={3}
            value={draft.description}
            onChange={(event) => onDraftChange({ ...draft, description: event.target.value })}
          />
        </label>

        {draft.editorMode === 'script' ? (
          <>
            <label className="field field-wide">
              <span>Sketch Script</span>
              <textarea
                className="code-editor"
                rows={18}
                value={draft.script}
                onChange={(event) => onDraftChange({ ...draft, script: event.target.value })}
              />
            </label>

            <div className="script-help field-wide">
              <strong>Script API</strong>
              <p>Return an object with optional `type`, `params`, and `triangles`.</p>
              <p>`defaults` contains the default params for the selected type.</p>
              <p>`helpers` exposes `random(min, max)`, `pick(values)`, `radians(deg)`, and `range(count, mapper)`.</p>
            </div>
          </>
        ) : (
          <>
            <label className="field field-wide">
              <span>Palette</span>
              <textarea
                rows={2}
                value={paletteValue}
                onChange={(event) => onDraftChange(updatePalette(draft, event.target.value))}
              />
            </label>

            <label className="field">
              <span>Placement</span>
              <select
                value={draft.params.placementMode}
                onChange={(event) => onDraftChange({
                  ...draft,
                  params: {
                    ...draft.params,
                    placementMode: event.target.value as PlacementMode
                  }
                })}
              >
                {Object.entries(placementModes).map(([mode, label]) => (
                  <option key={mode} value={mode}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Band Count</span>
              <input
                type="number"
                min={1}
                value={draft.params.bandCount}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'bandCount', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Triangle Count</span>
              <input
                type="number"
                min={1}
                value={draft.params.triangleCount}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'triangleCount', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Spread</span>
              <input
                type="number"
                step="0.01"
                min="0.1"
                value={draft.params.spread}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'spread', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Size Min</span>
              <input
                type="number"
                min={1}
                value={draft.params.sizeMin}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'sizeMin', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Size Max</span>
              <input
                type="number"
                min={1}
                value={draft.params.sizeMax}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'sizeMax', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Depth Min</span>
              <input
                type="number"
                value={draft.params.depthMin}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'depthMin', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Depth Max</span>
              <input
                type="number"
                value={draft.params.depthMax}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'depthMax', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Rotation Range</span>
              <input
                type="number"
                min={0}
                value={draft.params.rotationRange}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'rotationRange', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Tilt Range</span>
              <input
                type="number"
                min={0}
                value={draft.params.tiltRange}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'tiltRange', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Opacity Min</span>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1"
                value={draft.params.opacityMin}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'opacityMin', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Opacity Max</span>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1"
                value={draft.params.opacityMax}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'opacityMax', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Drift Speed</span>
              <input
                type="number"
                step="0.0001"
                value={draft.params.driftSpeed}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'driftSpeed', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Ambient Light</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={draft.params.ambientLight}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'ambientLight', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Key Light Intensity</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={draft.params.keyLightIntensity}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'keyLightIntensity', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Fill Light Intensity</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={draft.params.fillLightIntensity}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'fillLightIntensity', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Fog Near</span>
              <input
                type="number"
                min={0}
                value={draft.params.fogNear}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'fogNear', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Fog Far</span>
              <input
                type="number"
                min={0}
                value={draft.params.fogFar}
                onChange={(event) => onDraftChange(updateNumberParam(draft, 'fogFar', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Background Top</span>
              <input
                type="color"
                value={draft.params.backgroundTop}
                onChange={(event) => onDraftChange(updateStringParam(draft, 'backgroundTop', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Background Bottom</span>
              <input
                type="color"
                value={draft.params.backgroundBottom}
                onChange={(event) => onDraftChange(updateStringParam(draft, 'backgroundBottom', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Accent Color</span>
              <input
                type="color"
                value={draft.params.accentColor}
                onChange={(event) => onDraftChange(updateStringParam(draft, 'accentColor', event.target.value))}
              />
            </label>

            <label className="field">
              <span>Fill Color</span>
              <input
                type="color"
                value={draft.params.fillColor}
                onChange={(event) => onDraftChange(updateStringParam(draft, 'fillColor', event.target.value))}
              />
            </label>
          </>
        )}
      </div>
    </section>
  );
}
