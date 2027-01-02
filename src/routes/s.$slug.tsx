import { PublicImageSaveButton } from '@features/export/public-image-save-button';
import { useRollAnimation } from '@features/rolls/components/roll-animation';
import { RollViewer, RollViewerButton } from '@features/rolls/components/roll-viewer';
import { ARTIST_NAME } from '@shared/brand';
import { buildRollDownloadName } from '@shared/rolls/feed';
import type { PublicShare } from '@shared/rolls/shares';
import { isShareSlug } from '@shared/rolls/shares';
import { useState } from 'react';
import {
  data,
  isRouteErrorResponse,
  type LoaderFunctionArgs,
  type MetaFunction,
  useLoaderData,
  useRouteError
} from 'react-router';
import { Button } from '@/components/ui/button';
import { ShareArt } from '@/features/export/share-art';

export function headers() {
  return { 'Cache-Control': 'no-store' };
}
function notFound() {
  return data({ message: 'This share link is not available.' }, { status: 404 });
}

export function loader({ params, request, context }: LoaderFunctionArgs) {
  const slug = params.slug ?? '';
  if (!isShareSlug(slug)) throw notFound();
  const share = context.shares.publicShare(slug);
  if (!share) throw notFound();
  const imageUrl = new URL(share.imagePath, request.url).toString();
  return { share, imageUrl, publicUrl: new URL(`/s/${slug}`, request.url).href };
}

function shareDescription(share: PublicShare): string {
  return `${share.recipe} is a generative artwork by ${ARTIST_NAME}. View it full screen or explore more artwork in the gallery.`;
}

export const meta: MetaFunction<typeof loader> = ({ data: loaded }) => {
  if (!loaded) return [{ title: 'Shared roll · Canvas Sketch Vibe' }];
  const { share, imageUrl } = loaded;
  const imageHeight = Math.max(
    1,
    Math.round((share.pngWidth * share.canvasHeight) / Math.max(1, share.canvasWidth))
  );
  const description = shareDescription(share);
  return [
    { title: `${share.recipe} · Canvas Sketch Vibe` },
    { name: 'robots', content: 'noindex, nofollow' },
    { name: 'description', content: description },
    { property: 'og:type', content: 'article' },
    { property: 'og:url', content: loaded.publicUrl },
    { property: 'og:title', content: share.recipe },
    { property: 'og:description', content: description },
    { property: 'og:image', content: imageUrl },
    { property: 'og:image:width', content: String(share.pngWidth) },
    { property: 'og:image:height', content: String(imageHeight) },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: share.recipe },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: imageUrl }
  ];
};

export function PublicShareRoute() {
  const { share, publicUrl } = useLoaderData<typeof loader>();
  const animation = useRollAnimation(share.slug, true);
  const [viewing, setViewing] = useState<string | null>(null);
  const roll = {
    id: share.slug,
    recipe: share.recipe,
    seed: share.seed,
    artSrc: share.imagePath,
    publicUrl,
    recipeJson: share.includeRecipe ? (share.recipeJson ?? null) : null
  };
  const label = share.seed ? `${share.recipe}, seed ${share.seed}` : share.recipe;
  const imageHeight = Math.max(
    1,
    Math.round((share.pngWidth * share.canvasHeight) / Math.max(1, share.canvasWidth))
  );
  const filename = buildRollDownloadName({
    title: share.recipe,
    seed: share.seed,
    widthPx: share.pngWidth,
    heightPx: imageHeight,
    extension: 'png'
  });
  return (
    <main className="bg-mat flex min-h-svh flex-col items-center px-4 py-6 md:py-10">
      <article className="flex w-full max-w-4xl min-w-0 flex-col gap-4">
        <header className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight break-words">{share.recipe}</h1>
            <p className="text-muted-foreground">By {ARTIST_NAME}</p>
            {share.seed && <p className="break-all">Seed {share.seed}</p>}
          </div>
          <RollViewerButton roll={roll} onOpen={setViewing} className="shrink-0 md:inline-flex" />
        </header>
        <img
          src={animation.src ?? share.imagePath}
          alt={label}
          width={share.pngWidth}
          height={imageHeight}
          className="mx-auto h-auto max-h-[60svh] w-auto max-w-full object-contain"
        />
        {animation.control}
        <RollViewer rolls={[roll]} openId={viewing} onOpenChange={setViewing} />
        <div className="flex flex-wrap items-center justify-center gap-2 [&_button]:min-h-11 [&_button]:min-w-11">
          {share.offerSlug && (
            <Button asChild className="min-h-11">
              <a href={`/o/${share.offerSlug}`}>View offer</a>
            </Button>
          )}
          <Button asChild variant={share.offerSlug ? 'outline' : 'default'} className="min-h-11">
            <a href="/o">Browse gallery</a>
          </Button>
          <ShareArt src={share.imagePath} publicUrl={publicUrl} />
          <PublicImageSaveButton
            imagePath={share.imagePath}
            filename={filename}
            title={share.recipe}
            className="flex flex-col items-start gap-1"
          />
        </div>
        {share.includeRecipe && share.recipeJson ? (
          <details className="rounded-lg border bg-card p-4 text-sm">
            <summary className="min-h-11 cursor-pointer font-medium">Recipe JSON</summary>
            <pre className="mt-3 overflow-x-auto font-mono text-xs whitespace-pre-wrap break-all">
              {JSON.stringify(share.recipeJson, null, 2)}
            </pre>
          </details>
        ) : null}
      </article>
    </main>
  );
}

export function PublicShareErrorBoundary() {
  const error = useRouteError();
  const status = isRouteErrorResponse(error) ? error.status : 500;
  return (
    <main className="bg-mat flex min-h-svh items-center px-4 py-16">
      <div className="mx-auto flex w-full max-w-md flex-col gap-2">
        <p className="text-brand font-mono text-xs tabular-nums">{status}</p>
        <h1 className="text-2xl font-semibold tracking-tight">This share link is not available.</h1>
        <p className="text-muted-foreground text-sm">
          It may have been unpublished, or the link is wrong. Ask the person who shared it for a new one.
        </p>
      </div>
    </main>
  );
}

export { PublicShareErrorBoundary as ErrorBoundary };
export default PublicShareRoute;
