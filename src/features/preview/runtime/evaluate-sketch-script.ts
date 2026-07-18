import * as THREE from 'three';
import { getDefaultSketchParams } from '@shared/sketch';
import type { SketchDocument, SketchParams, SketchScriptResult } from '@shared/sketch';

interface ScriptHelpers {
  random: (min: number, max: number) => number;
  pick: <Value>(values: Value[]) => Value;
  radians: (degrees: number) => number;
  range: <Value>(count: number, mapper: (index: number) => Value) => Value[];
}

function randomRange(min: number, max: number): number {
  return THREE.MathUtils.randFloat(min, max);
}

function createScriptHelpers(): ScriptHelpers {
  return {
    random: (min, max) => randomRange(min, max),
    pick: <Value,>(values: Value[]) => values[Math.floor(Math.random() * values.length)],
    radians: (degrees) => THREE.MathUtils.degToRad(degrees),
    range: <Value,>(count: number, mapper: (index: number) => Value) =>
      Array.from({ length: count }, (_entry, index) => mapper(index))
  };
}

export function evaluateSketchScript(sketch: SketchDocument): SketchScriptResult {
  const script = sketch.script.trim();
  if (!script) {
    return {};
  }

  const evaluator = new Function(
    'defaults',
    'helpers',
    `"use strict";\n${script}`
  ) as (defaults: SketchParams, helpers: ScriptHelpers) => SketchScriptResult;

  const result = evaluator(getDefaultSketchParams(sketch.type), createScriptHelpers());
  return typeof result === 'object' && result ? result : {};
}
