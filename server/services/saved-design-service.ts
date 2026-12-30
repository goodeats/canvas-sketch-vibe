import { RecipeError } from '@canvas-sketch-vibe/triangle-core';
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
import { getErrorMessage, getErrorStatus } from '../errors.js';
import type { ApplyPaletteResult, AppStore, PaletteRow } from '../persistence/index.js';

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
  if (error instanceof RecipeError || error instanceof SavedDesignInputError)
    return json({ message: error.message }, 400);
  if (error instanceof StoreError) {
    return json({ message: error.message }, error.status);
  }
  return json({ message: getErrorMessage(error, fallback) }, getErrorStatus(error));
}

/** Named palette CRUD + apply for Lab / JSON clients (PAT-212) and library pages (PAT-213). */
export function createSavedDesigns(store: AppStore): SavedDesignsApi {
  return {
    listJson(url) {
      try {
        const kind = url.searchParams.get('kind');
        if (kind === 'style') return json({ designs: store.savedDesigns.listStyles() });
        if (kind && kind !== 'palette') {
          return json({ message: `unsupported saved-design kind "${kind}"` }, 400);
        }
        return json({ designs: store.savedDesigns.listPalettes().map(toSummary) });
      } catch (error) {
        return failure(error, 'Could not list saved designs.');
      }
    },

    getJson(id) {
      try {
        if (store.savedDesigns.isStyle(id)) return json({ design: store.savedDesigns.getStyle(id) });
        return json({ design: toSummary(store.savedDesigns.getPalette(id)) });
      } catch (error) {
        return failure(error, 'Could not load saved design.');
      }
    },

    createJson(body) {
      try {
        if (body && typeof body === 'object' && 'kind' in body && body.kind === 'style') {
          const { kind, ...input } = body;
          const { style, ...rest } = store.savedDesigns.saveStyle(input);
          return json({ design: style, ...rest }, rest.created ? 201 : 200);
        }
        const input = parseSavePaletteBody(body);
        const saved = store.savedDesigns.createPalette(input);
        return json(
          {
            design: toSummary(saved.palette),
            created: saved.created,
            propagated: saved.propagated.map(toApply)
          },
          201
        );
      } catch (error) {
        return failure(error, 'Could not save palette.');
      }
    },

    patchJson(id, body) {
      try {
        if (store.savedDesigns.isStyle(id)) {
          const { style, propagated } = store.savedDesigns.saveStyle(body, id);
          return json({ design: style, propagated });
        }
        const patch = parsePatchPaletteBody(body);
        let palette = store.savedDesigns.getPalette(id);
        let propagated: ApplyPaletteResult[] = [];
        if (patch.colors) {
          const saved = store.savedDesigns.overwritePalette({
            name: palette.name,
            colors: patch.colors
          });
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
        if (store.savedDesigns.isStyle(id)) store.savedDesigns.deleteStyle(id);
        else store.savedDesigns.deletePalette(id);
        return empty(204);
      } catch (error) {
        return failure(error, 'Could not delete palette.');
      }
    },

    applyJson(id, body) {
      try {
        if (store.savedDesigns.isStyle(id)) {
          if (!body || typeof body !== 'object' || 'name' in body)
            return json({ message: 'Expected recipe and optional mode' }, 400);
          return json({ apply: store.savedDesigns.applyStyle({ ...body, name: id }) });
        }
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
