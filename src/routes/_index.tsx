import { redirect } from 'react-router';

/** Authenticated home is the rolls library until the canvas editor has its own landing page. */
export function loader() {
  return redirect('/rolls');
}

export function IndexRoute() {
  return null;
}

export default IndexRoute;
