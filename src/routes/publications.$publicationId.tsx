import { publicationPath } from '@shared/studio/publications';
import { type LoaderFunctionArgs, redirect } from 'react-router';

/** Old address of one Posting log entry. Ids did not change. */
export function publicationRedirectLoader({ params, request }: LoaderFunctionArgs) {
  return redirect(`${publicationPath(params.publicationId ?? '')}${new URL(request.url).search}`);
}

export { publicationRedirectLoader as loader };
