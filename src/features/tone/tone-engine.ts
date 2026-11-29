import { RELEASED_ENGINE_VERSIONS } from '@canvas-sketch-vibe/triangle-core/engine-info';
import { TONE_MIN_ENGINE_VERSION } from '@shared/sketch';

/** True when the pinned engine is 2.3.0 or later in `RELEASED_ENGINE_VERSIONS`. */
export function engineSupportsTone(engineVersion: string): boolean {
  const versions: readonly string[] = RELEASED_ENGINE_VERSIONS;
  const first = versions.indexOf(TONE_MIN_ENGINE_VERSION);
  return first >= 0 && versions.indexOf(engineVersion) >= first;
}
