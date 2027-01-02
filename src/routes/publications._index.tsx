import { PUBLICATIONS_PATH } from '@shared/studio/publications';
import { type LoaderFunctionArgs, redirect } from 'react-router';

/** Old address of the Posting log. Keeps bookmarks working. */
export function publicationsRedirectLoader({ request }: LoaderFunctionArgs) {
  return redirect(`${PUBLICATIONS_PATH}${new URL(request.url).search}`);
}

export { publicationsRedirectLoader as loader };
