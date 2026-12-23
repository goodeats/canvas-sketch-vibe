import { formatCreated } from '@features/rolls/components/roll-time';
import type { ArtworkSummary } from '@shared/studio/artworks';
import type { OfferSummary } from '@shared/studio/offers';
import {
  formatPublicationMoney,
  PUBLICATION_STATUS_LABELS,
  type PublicationActionResult,
  type PublicationSummary,
  publicationCardMeta,
  publicationPath
} from '@shared/studio/publications';
import { Megaphone, Plus, Trash2 } from 'lucide-react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PublicationFields } from './publication-fields';

function PublicationCard({ publication }: { publication: PublicationSummary }) {
  return (
    <li className="bg-card flex min-w-0 flex-col gap-3 rounded-xl p-4 ring-1 ring-foreground/10">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="min-w-0 text-base font-medium break-words">
            <Link
              to={publicationPath(publication.id)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {publication.channel}
            </Link>
          </h2>
          <p className="text-muted-foreground text-xs">
            {publicationCardMeta(publication)} · {publication.subjectLabel} ·{' '}
            {formatPublicationMoney(publication.priceCents)} · updated {formatCreated(publication.updatedAt)}
          </p>
        </div>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="publicationId" value={publication.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground hover:text-destructive size-11 shrink-0"
            aria-label={`Delete ${publication.channel} publication`}
            onClick={(event) => {
              if (
                !window.confirm(
                  `Delete the “${publication.channel}” publication? The linked offer or artwork stays.`
                )
              ) {
                event.preventDefault();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </Form>
      </div>
      <p className="text-muted-foreground min-w-0 text-sm leading-6 break-words">
        {publication.notes || 'No notes yet.'}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="secondary">{publication.type}</Badge>
        <Badge variant="outline">{PUBLICATION_STATUS_LABELS[publication.status]}</Badge>
        {publication.targetOfferLabel ? (
          <Badge variant="outline">promo → {publication.targetOfferLabel}</Badge>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">
        Visits {publication.visits} · Favorites {publication.favorites} · Orders {publication.orders} · Clicks{' '}
        {publication.clicks}
      </p>
    </li>
  );
}

export function PublicationsList({
  publications,
  offers,
  artworks,
  result
}: {
  publications: PublicationSummary[];
  offers: OfferSummary[];
  artworks: ArtworkSummary[];
  result?: PublicationActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';
  const canCreate = offers.length > 0 || artworks.length > 0;

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Publications</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          Channel listings and promos for one offer or one artwork. Enter price, fees, net, and metrics by
          hand — there is no storefront sync or checkout here.
        </p>
      </header>

      {result ? (
        <p
          role={result.ok ? 'status' : 'alert'}
          className={
            result.ok
              ? 'text-brand text-sm'
              : 'border-destructive/40 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm'
          }
        >
          {result.message}
        </p>
      ) : null}

      <Form
        method="post"
        className="flex min-w-0 flex-col gap-3 rounded-xl border p-4 md:p-5"
        aria-labelledby="new-publication-heading"
      >
        <input type="hidden" name="intent" value="create" />
        <div className="flex flex-col gap-1">
          <h2 id="new-publication-heading" className="text-sm font-medium">
            New publication
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Publish exactly one offer or artwork on a channel. A promo also needs the offer it sends traffic
            to.
          </p>
        </div>
        <PublicationFields offers={offers} artworks={artworks} publication={null} />
        <div>
          <Button type="submit" className="min-h-11" disabled={busy || !canCreate}>
            <Plus aria-hidden="true" />
            Create publication
          </Button>
        </div>
      </Form>

      {publications.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Megaphone className="size-4" aria-hidden="true" />
            No publications yet
          </h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Create one above for a Gumroad listing, Etsy shop, X promo, or print shop. Deleting a publication
            never deletes the offer or roll.
          </p>
        </div>
      ) : (
        <section aria-labelledby="publications-heading" className="flex min-w-0 flex-col gap-3">
          <h2 id="publications-heading" className="text-sm font-medium">
            All publications
          </h2>
          <ul className="grid min-w-0 list-none grid-cols-1 gap-4 lg:grid-cols-2">
            {publications.map((publication) => (
              <PublicationCard key={publication.id} publication={publication} />
            ))}
          </ul>
        </section>
      )}

      <p className="text-muted-foreground text-xs">
        {publications.length} {publications.length === 1 ? 'publication' : 'publications'}, newest first.
      </p>
    </main>
  );
}
