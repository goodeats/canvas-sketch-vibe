import { PublicImageSaveButton } from '@features/export/public-image-save-button';
import { ARTIST_NAME } from '@shared/brand';
import { buildRollDownloadName } from '@shared/rolls/feed';
import { LANDING_BRAND, type PublicLanding, SOCIAL_SIZE } from '@shared/studio/landings';
import { formatOfferPrice } from '@shared/studio/offers';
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

function notFound() {
  return data({ message: 'This landing page is not available.' }, { status: 404 });
}

export function loader({ params, request, context }: LoaderFunctionArgs) {
  const slug = params.slug ?? '';
  const signedIn = Boolean(context.currentUser ?? context.auth?.isSignedIn());
  const landing: PublicLanding | null = context.landings.publicLanding(slug, { signedIn });
  if (!landing) throw notFound();
  const imageUrl = new URL(landing.artworks[0]!.imagePath + '?social=1', request.url).toString();
  return { landing, imageUrl, publicUrl: new URL(`/o/${slug}`, request.url).href };
}

function landingDescription(landing: PublicLanding): string {
  if (landing.body) return landing.body;
  const price = formatOfferPrice(landing.offer.basePriceCents, landing.offer.currency);
  return `${landing.headline} · ${landing.offer.license} · ${price}`;
}

export const meta: MetaFunction<typeof loader> = ({ data: loaded }) => {
  if (!loaded) return [{ title: `${LANDING_BRAND}` }];
  const { landing, imageUrl } = loaded;

  const description = landingDescription(landing);
  const robots = landing.live ? 'index, follow' : 'noindex, nofollow';
  return [
    { title: `${landing.headline} · ${LANDING_BRAND}` },
    { name: 'robots', content: robots },
    { name: 'description', content: description },
    { property: 'og:type', content: 'website' },
    { property: 'og:url', content: loaded.publicUrl },
    { property: 'og:title', content: landing.headline },
    { property: 'og:description', content: description },
    { property: 'og:image', content: imageUrl },
    { property: 'og:image:width', content: String(SOCIAL_SIZE.width) },
    { property: 'og:image:height', content: String(SOCIAL_SIZE.height) },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: landing.headline },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: imageUrl }
  ];
};

function OfferFacts({ landing }: { landing: PublicLanding }) {
  const price = formatOfferPrice(landing.offer.basePriceCents, landing.offer.currency);
  const sizes = landing.offer.sizeSet.length > 0 ? landing.offer.sizeSet.join(', ') : 'Sizes on storefront';
  return (
    <dl className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-1">
        <dt className="text-muted-foreground text-xs tracking-wide uppercase">License</dt>
        <dd className="text-sm font-medium capitalize">{landing.offer.license}</dd>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <dt className="text-muted-foreground text-xs tracking-wide uppercase">Sizes</dt>
        <dd className="text-sm font-medium break-words">{sizes}</dd>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <dt className="text-muted-foreground text-xs tracking-wide uppercase">Price</dt>
        <dd className="text-sm font-medium tabular-nums">{price}</dd>
      </div>
    </dl>
  );
}

export function PublicLandingRoute() {
  const { landing, publicUrl } = useLoaderData<typeof loader>();
  const hero = landing.artworks[0]!;
  const filename = buildRollDownloadName({
    title: landing.headline,
    widthPx: hero.width,
    heightPx: hero.height,
    extension: 'png'
  });

  return (
    <div className="bg-mat text-foreground flex min-h-svh flex-col">
      <header className="border-border/60 flex h-12 shrink-0 items-center border-b px-4 md:px-6">
        <p className="text-brand text-base font-semibold tracking-tight">{LANDING_BRAND}</p>
      </header>

      {!landing.live ? (
        <div
          role="status"
          className="border-border bg-muted/70 text-muted-foreground border-b px-4 py-2 text-center text-sm md:px-6"
        >
          Preview · not live
        </div>
      ) : null}

      <main className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 md:gap-8 md:px-6 md:py-10">
        <img
          src={hero.imagePath}
          alt={landing.headline}
          width={hero.width}
          height={hero.height}
          className="max-h-[65svh] w-full object-contain rounded-sm"
        />

        <header className="flex min-w-0 flex-col gap-3">
          <h1 className="text-3xl font-semibold tracking-tight break-words md:text-4xl">
            {landing.headline}
          </h1>
          <p className="text-muted-foreground">By {ARTIST_NAME}</p>
          {landing.body ? (
            <p className="text-muted-foreground text-base leading-7 break-words md:text-lg">{landing.body}</p>
          ) : null}
        </header>

        <section aria-label="Offer details" className="flex min-w-0 flex-col gap-3">
          <OfferFacts landing={landing} />
        </section>

        <div>
          {landing.ctaHref ? (
            <Button
              asChild
              size="comfortable"
              className="w-full md:w-auto md:min-w-56 text-primary-foreground!"
            >
              <a href={landing.ctaHref}>{landing.ctaLabel}</a>
            </Button>
          ) : (
            <p className="text-muted-foreground text-sm">This offer is not linked to a storefront yet.</p>
          )}
        </div>
        {landing.artworks.slice(1).map((art, index) => (
          <img
            key={art.imagePath}
            src={art.imagePath}
            alt={landing.headline + ' · ' + (index + 2)}
            width={art.width}
            height={art.height}
            className="max-h-[75svh] w-full rounded-sm object-contain"
          />
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <ShareArt src={hero.imagePath} publicUrl={landing.live ? publicUrl : undefined} />
          <PublicImageSaveButton
            imagePath={hero.imagePath}
            filename={filename}
            title={landing.headline}
            className="flex flex-col items-start gap-1"
          />
        </div>
      </main>
    </div>
  );
}

export function PublicLandingErrorBoundary() {
  const error = useRouteError();
  const status = isRouteErrorResponse(error) ? error.status : 500;
  return (
    <main className="bg-mat flex min-h-svh flex-col">
      <header className="border-border/60 flex h-12 shrink-0 items-center border-b px-4 md:px-6">
        <p className="text-brand text-base font-semibold tracking-tight">{LANDING_BRAND}</p>
      </header>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-2 px-4 py-16">
        <p className="text-brand font-mono text-xs tabular-nums">{status}</p>
        <h1 className="text-2xl font-semibold tracking-tight">This landing page is not available.</h1>
        <p className="text-muted-foreground text-sm">It may be unpublished, or the link is wrong.</p>
      </div>
    </main>
  );
}

export { PublicLandingErrorBoundary as ErrorBoundary };
export default PublicLandingRoute;
