import { PublicImageSaveButton } from '@features/export/public-image-save-button';
import { RollViewer, RollViewerButton } from '@features/rolls/components/roll-viewer';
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
import { ShareArt } from '@/features/export/share-art';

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
  if (share.includeRecipe && share.seed) return `A roll of ${share.recipe} · seed ${share.seed}`;
  return `A roll of ${share.recipe}.`;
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
        <div className="relative">
          <img
            src={share.imagePath}
            alt={label}
            width={share.pngWidth}
            height={imageHeight}
            className="h-auto w-full rounded-sm object-contain"
          />
          <RollViewerButton
            roll={roll}
            onOpen={setViewing}
            className="absolute top-2 right-2 bg-background/90"
          />
        </div>
        <RollViewer rolls={[roll]} openId={viewing} onOpenChange={setViewing} />
        <header className="flex min-w-0 flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{share.recipe}</h1>
          <p className="text-muted-foreground font-mono text-xs break-all tabular-nums">
            {share.seed ? `seed ${share.seed}` : 'Shared roll'}
          </p>
          <ShareArt src={share.imagePath} publicUrl={publicUrl} />
          <PublicImageSaveButton
            imagePath={share.imagePath}
            filename={filename}
            title={share.recipe}
            className="flex flex-col items-start gap-1"
          />
        </header>
        {share.includeRecipe && share.recipeJson ? (
          <details className="rounded-lg border bg-card p-4 text-sm">
            <summary className="cursor-pointer font-medium">Recipe JSON</summary>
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
