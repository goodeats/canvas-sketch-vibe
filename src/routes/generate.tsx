import { redirect } from 'react-router';

/** Legacy path: `#/generate` and `/generate` both land on prompts. */
export function generateLoader() {
  return redirect('/prompts');
}

export { generateLoader as loader };
