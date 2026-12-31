import { ARTIST_NAME } from '@shared/brand';
import { LANDING_BRAND, type LandingsApi } from '@shared/studio/landings';
import { type LoaderFunctionArgs, useLoaderData } from 'react-router';

export function loader({ context }: LoaderFunctionArgs): ReturnType<LandingsApi['gallery']> {
  return context.landings.gallery();
}
export function meta() {
  return [{ title: `Gallery · ${LANDING_BRAND}` }];
}
export default function Gallery() {
  const offers = useLoaderData<typeof loader>();
  return (
    <main className="bg-mat min-h-svh px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-3xl font-semibold tracking-tight">Gallery</h1>
        <p className="mt-1 text-muted-foreground">Artwork by {ARTIST_NAME}</p>
        {offers.length ? (
          <ul className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((offer) => (
              <li key={offer.slug}>
                <a className="group block" href={`/o/${offer.slug}`}>
                  <img
                    loading="lazy"
                    alt=""
                    src={offer.imagePath}
                    className="aspect-square w-full object-contain"
                  />
                  <h2 className="mt-3 text-lg font-medium break-words group-hover:underline">
                    {offer.headline}
                  </h2>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-8">The gallery is empty for now. Check back soon for new artwork.</p>
        )}
      </div>
    </main>
  );
}
