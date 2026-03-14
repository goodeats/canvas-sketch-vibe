import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import {
  buildSketchDraft,
  getDefaultSketchParams
} from '../shared/sketch';
import type {
  CreateSketchInput,
  SketchDocument,
  SketchDraft
} from '../shared/sketch';
import { createSketch, deleteSketch, fetchSketches, updateSketch } from './api/sketchApi';
import { SketchCanvas } from './components/SketchCanvas';
import { SketchEditor } from './components/SketchEditor';

function buildDraftFromSketch(sketch: SketchDocument): SketchDraft {
  return {
    name: sketch.name,
    description: sketch.description,
    type: sketch.type,
    params: {
      ...getDefaultSketchParams(sketch.type),
      ...sketch.params
    }
  };
}

function AppContent() {
  const navigate = useNavigate();
  const { sketchId } = useParams();

  const [sketches, setSketches] = useState<SketchDocument[]>([]);
  const [draft, setDraft] = useState<SketchDraft>(buildSketchDraft());
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setIsLoading(true);
        const nextSketches = await fetchSketches();
        setSketches(nextSketches);
        setError(null);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Failed to load sketches.');
      } finally {
        setIsLoading(false);
      }
    };

    void load();
  }, []);

  const selectedSketch = useMemo(
    () => sketches.find((sketch) => sketch.id === sketchId) ?? null,
    [sketchId, sketches]
  );

  useEffect(() => {
    if (selectedSketch) {
      setDraft(buildDraftFromSketch(selectedSketch));
      return;
    }

    if (!sketchId) {
      setDraft(buildSketchDraft());
    }
  }, [selectedSketch, sketchId]);

  useEffect(() => {
    if (!isLoading && !sketchId && sketches.length > 0) {
      navigate(`/sketches/${sketches[0].id}`, { replace: true });
    }
  }, [isLoading, navigate, sketchId, sketches]);

  const previewSketch = useMemo<SketchDocument>(() => {
    if (selectedSketch) {
      return {
        ...selectedSketch,
        ...draft,
        params: draft.params
      };
    }

    return {
      id: 'preview',
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
      ...draft
    };
  }, [draft, selectedSketch]);

  const handleCreate = async () => {
    try {
      setIsCreating(true);
      setError(null);
      const payload: CreateSketchInput = {
        name: draft.name,
        description: draft.description,
        type: draft.type,
        params: draft.params
      };
      const created = await createSketch(payload);
      const nextSketches = await fetchSketches();
      setSketches(nextSketches);
      navigate(`/sketches/${created.id}`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Failed to create sketch.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSave = async () => {
    if (!selectedSketch) {
      return;
    }

    try {
      setIsSaving(true);
      setError(null);
      const updated = await updateSketch(selectedSketch.id, {
        name: draft.name,
        description: draft.description,
        type: draft.type,
        params: draft.params
      });
      const nextSketches = await fetchSketches();
      setSketches(nextSketches);
      navigate(`/sketches/${updated.id}`, { replace: true });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to save sketch.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedSketch) {
      return;
    }

    const shouldDelete = window.confirm(`Delete ${selectedSketch.name}? This removes ${selectedSketch.id}.json from the repo.`);
    if (!shouldDelete) {
      return;
    }

    try {
      setError(null);
      await deleteSketch(selectedSketch.id);
      const nextSketches = await fetchSketches();
      setSketches(nextSketches);

      if (nextSketches.length > 0) {
        navigate(`/sketches/${nextSketches[0].id}`, { replace: true });
      } else {
        navigate('/', { replace: true });
        setDraft(buildSketchDraft());
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Failed to delete sketch.');
    }
  };

  const handleReset = () => {
    setDraft(selectedSketch ? buildDraftFromSketch(selectedSketch) : buildSketchDraft(draft.type));
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div>
            <h1>Canvas Sketch Vibe</h1>
            <p>React + TypeScript + file-backed sketch CRUD.</p>
          </div>
          <button
            className="button primary"
            type="button"
            onClick={() => {
              setDraft(buildSketchDraft());
              navigate('/', { replace: true });
            }}
          >
            New Sketch
          </button>
        </div>

        <div className="sidebar-list">
          {sketches.map((sketch) => (
            <Link
              key={sketch.id}
              className={`sketch-link ${sketch.id === selectedSketch?.id ? 'active' : ''}`}
              to={`/sketches/${sketch.id}`}
            >
              <strong>{sketch.name}</strong>
              <span>{sketch.type}</span>
              <small>{sketch.id}.json</small>
            </Link>
          ))}
        </div>
      </aside>

      <main className="workspace">
        <section className="preview-panel">
          <div className="preview-meta">
            <div>
              <h2>{previewSketch.name || 'Untitled Sketch'}</h2>
              <p>{previewSketch.description || 'Edit the form to shape the live preview.'}</p>
            </div>
            <div className="meta-pill-row">
              <span className="pill">{previewSketch.type}</span>
              <span className="pill">{selectedSketch ? `${selectedSketch.id}.json` : 'unsaved sketch'}</span>
            </div>
          </div>
          <SketchCanvas sketch={previewSketch} />
        </section>

        <SketchEditor
          draft={draft}
          selectedSketch={selectedSketch}
          isSaving={isSaving}
          isCreating={isCreating}
          onDraftChange={setDraft}
          onSave={() => void handleSave()}
          onCreate={() => void handleCreate()}
          onDelete={() => void handleDelete()}
          onReset={handleReset}
        />
      </main>

      {isLoading ? <div className="status-banner">Loading sketches...</div> : null}
      {error ? <div className="status-banner error">{error}</div> : null}
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<AppContent />} />
      <Route path="/sketches/:sketchId" element={<AppContent />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
