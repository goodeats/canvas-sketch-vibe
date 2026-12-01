import type { ApplyPaletteResult, PaletteRow, RecipeStore } from '@canvas-sketch-vibe/triangle-core/store';
import { StoreError } from '@canvas-sketch-vibe/triangle-core/store';
import {
  type PaletteApplyResult,
  type PaletteSummary,
  parseApplyPaletteBody,
  parsePatchPaletteBody,
  parseSavePaletteBody,
  type SavedDesignHttpResult,
  SavedDesignInputError,
  type SavedDesignsApi
} from '../../shared/saved-designs.js';

const json = (body: unknown, status = 200, allow?: string): SavedDesignHttpResult => ({
  kind: 'json',
  status,
  body,
  ...(allow ? { allow } : {})
});

const empty = (status: number): SavedDesignHttpResult => ({ kind: 'empty', status });

function toSummary(row: PaletteRow): PaletteSummary {
  return {
    id: row.id,
    kind: 'palette',
    name: row.name,
    colors: row.colors,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    linkCount: row.linkCount
  };
}

function toApply(result: ApplyPaletteResult): PaletteApplyResult {
  return {
    palette: toSummary(result.palette),
    recipe: result.recipe,
    recipeId: result.recipeId,
    layerIndex: result.layerIndex,
    mode: result.mode,
    revision: result.revision,
    engineVersion: result.engineVersion,
    created: result.created,
    colors: result.colors
  };
}

function failure(error: unknown, fallback: string): SavedDesignHttpResult {
  if (error instanceof SavedDesignInputError) return json({ message: error.message }, 400);
  if (error instanceof StoreError) {
    return json({ message: error.message }, error.status);
  }
  return json({ message: error instanceof Error && error.message ? error.message : fallback }, 500);
}

/** Named palette CRUD + apply for Lab / JSON clients (PAT-212) and library pages (PAT-213). */
export function createSavedDesigns(store: RecipeStore): SavedDesignsApi {
  return {
    listJson(url) {
      try {
        const kind = url.searchParams.get('kind');
        if (kind && kind !== 'palette') {
          return json({ message: `unsupported saved-design kind "${kind}" (v1 is palette only)` }, 400);
        }
        return json({ designs: store.savedDesigns.listPalettes().map(toSummary) });
      } catch (error) {
        return failure(error, 'Could not list saved designs.');
      }
    },

    getJson(id) {
      try {
        return json({ design: toSummary(store.savedDesigns.getPalette(id)) });
      } catch (error) {
        return failure(error, 'Could not load saved design.');
      }
    },

    createJson(body) {
      try {
        const input = parseSavePaletteBody(body);
        const saved = store.savedDesigns.savePalette(input);
        return json(
          {
            design: toSummary(saved.palette),
            created: saved.created,
            propagated: saved.propagated.map(toApply)
          },
          saved.created ? 201 : 200
        );
      } catch (error) {
        return failure(error, 'Could not save palette.');
      }
    },

    patchJson(id, body) {
      try {
        const patch = parsePatchPaletteBody(body);
        let palette = store.savedDesigns.getPalette(id);
        let propagated: ApplyPaletteResult[] = [];
        if (patch.colors) {
          const saved = store.savedDesigns.savePalette({ name: palette.name, colors: patch.colors });
          palette = saved.palette;
          propagated = saved.propagated;
        }
        if (patch.name && patch.name !== palette.name) {
          palette = store.savedDesigns.renamePalette(palette.id, patch.name);
        }
        return json({ design: toSummary(palette), propagated: propagated.map(toApply) });
      } catch (error) {
        return failure(error, 'Could not update palette.');
      }
    },

    deleteJson(id) {
      try {
        store.savedDesigns.deletePalette(id);
        return empty(204);
      } catch (error) {
        return failure(error, 'Could not delete palette.');
      }
    },

    applyJson(id, body) {
      try {
        const input = parseApplyPaletteBody(body);
        const result = store.savedDesigns.applyPalette({
          palette: id,
          recipe: input.recipe,
          layerIndex: input.layerIndex,
          mode: input.mode
        });
        return json({ apply: toApply(result) });
      } catch (error) {
        return failure(error, 'Could not apply palette.');
      }
    },

    list() {
      return store.savedDesigns.listPalettes().map(toSummary);
    },

    find(id) {
      try {
        return toSummary(store.savedDesigns.getPalette(id));
      } catch (error) {
        if (error instanceof StoreError) return null;
        throw error;
      }
    },

    rename(id, name) {
      return toSummary(store.savedDesigns.renamePalette(id, name));
    },

    delete(id) {
      store.savedDesigns.deletePalette(id);
    }
  };
}
