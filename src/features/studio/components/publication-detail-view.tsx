import { formatCreated } from '@features/rolls/components/roll-time';
import { type ArtworkSummary, artworkPath } from '@shared/studio/artworks';
import {
  CAMPAIGN_STATUS_LABELS,
  CAMPAIGN_VARIANT_RESULT_LABELS,
  campaignPath,
  formatMetricValue
} from '@shared/studio/campaigns';
import { type OfferSummary, offerPath } from '@shared/studio/offers';
import {
  PUBLICATION_FEE_HELP,
  PUBLICATION_STATUS_LABELS,
  PUBLICATIONS_PATH,
  type PublicationActionResult,
  type PublicationDetail
} from '@shared/studio/publications';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PublicationFields } from './publication-fields';

export function PublicationDetailView({
  publication,
  offers,
  artworks,
  result
}: {
  publication: PublicationDetail;
  offers: OfferSummary[];
  artworks: ArtworkSummary[];
  result?: PublicationActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 min-h-11">
          <Link to={PUBLICATIONS_PATH}>
            <ArrowLeft aria-hidden="true" />
            Publications
          </Link>
        </Button>
      </div>

      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{publication.channel}</h1>
          <Badge variant="secondary">{publication.type}</Badge>
          <Badge variant="outline">{PUBLICATION_STATUS_LABELS[publication.status]}</Badge>
        </div>
        <p className="text-muted-foreground text-sm leading-6">
          Manual tracking for a channel listing or promo. Edit the fields below. Deleting this publication
          never deletes the linked offer or artwork.
        </p>
        <p className="text-muted-foreground text-sm">
          Published item:{' '}
          {publication.offerId ? (
            <Link
              to={offerPath(publication.offerId)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {publication.subjectLabel}
            </Link>
          ) : publication.rollId ? (
            <Link
              to={artworkPath(publication.rollId)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {publication.subjectLabel}
            </Link>
          ) : (
            publication.subjectLabel
          )}
          {publication.targetOfferId && publication.targetOfferLabel ? (
            <>
              {' '}
              · promo target{' '}
              <Link
                to={offerPath(publication.targetOfferId)}
                className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {publication.targetOfferLabel}
              </Link>
            </>
          ) : null}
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

      <section aria-labelledby="publication-details-heading" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="publication-details-heading" className="text-sm font-medium">
            Publication details
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Price, fees, and net are notes you type in. {PUBLICATION_FEE_HELP}
          </p>
        </div>
        <Form method="post" className="flex min-w-0 flex-col gap-3">
          <input type="hidden" name="intent" value="save" />
          <PublicationFields offers={offers} artworks={artworks} publication={publication} />
          <div>
            <Button type="submit" className="min-h-11" disabled={busy}>
              Save publication
            </Button>
          </div>
        </Form>
      </section>

      <section
        aria-labelledby="publication-campaigns-heading"
        className="flex min-w-0 flex-col gap-3 border-t pt-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="publication-campaigns-heading" className="text-sm font-medium">
            Campaigns
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Creative variants that link this publication for reference numbers only.
          </p>
        </div>
        {publication.campaigns.length === 0 ? (
          <p className="text-muted-foreground text-sm leading-6">
            Not linked to any campaign variant. Open{' '}
            <Link
              to="/campaigns"
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Campaigns
            </Link>{' '}
            to attach it.
          </p>
        ) : (
          <ul className="grid min-w-0 list-none grid-cols-1 gap-2 md:grid-cols-2">
            {publication.campaigns.map((link) => (
              <li
                key={link.variantId}
                className="bg-card flex min-w-0 flex-col gap-1 rounded-lg border p-2.5"
              >
                <Link
                  to={campaignPath(link.campaignId)}
                  className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {link.campaignName}
                </Link>
                <p className="text-muted-foreground text-xs">
                  {link.angleName} · {CAMPAIGN_STATUS_LABELS[link.campaignStatus]} ·{' '}
                  {CAMPAIGN_VARIANT_RESULT_LABELS[link.result]} · {link.metricLabel}{' '}
                  {formatMetricValue(link.metricValue)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="delete-publication-heading"
        className="flex min-w-0 flex-col gap-2 border-t pt-6"
      >
        <h2 id="delete-publication-heading" className="text-sm font-medium">
          Delete publication
        </h2>
        <p className="text-muted-foreground text-sm leading-6">
          This removes the channel listing record only. The linked offer and artwork stay in Studio.
        </p>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <Button
            type="submit"
            variant="outline"
            className="text-destructive hover:text-destructive min-h-11"
            disabled={busy}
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
            Delete this publication
          </Button>
        </Form>
      </section>

      <p className="text-muted-foreground text-xs">Created {formatCreated(publication.createdAt)}</p>
    </main>
  );
}
