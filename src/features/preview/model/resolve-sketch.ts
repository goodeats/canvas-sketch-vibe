import { mergeSketchParams } from '@shared/sketch';
import type { ScriptTriangleSpec, SketchDocument, SketchType } from '@shared/sketch';
import { evaluateSketchScript } from '../runtime/evaluate-sketch-script';

export interface ResolvedSketch {
  sketch: SketchDocument;
  triangles?: ScriptTriangleSpec[];
}

export function resolveSketch(sketch: SketchDocument): ResolvedSketch {
  if (sketch.editorMode !== 'script') {
    return { sketch };
  }

  const result = evaluateSketchScript(sketch);
  const nextType: SketchType = result.type ?? sketch.type;
  const mergedParams = mergeSketchParams(nextType, {
    ...sketch.params,
    ...result.params
  });

  return {
    sketch: {
      ...sketch,
      type: nextType,
      params: mergedParams
    },
    triangles: Array.isArray(result.triangles) ? result.triangles : undefined
  };
}
