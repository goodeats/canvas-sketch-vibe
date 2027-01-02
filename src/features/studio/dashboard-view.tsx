import { collectionPath } from '@shared/studio/collections';
import {
  type DashboardMetrics,
  formatDashboardMoney,
  formatDashboardPerVisit,
  formatDashboardRate
} from '@shared/studio/dashboard-metrics';
import { offerPath } from '@shared/studio/offers';
import { Link } from 'react-router';
import { LibraryLayout } from '@/components/layout/library-layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FieldRow } from '@/components/ui/field-row';
import { PageTitle, SectionHeader } from '@/components/ui/section-header';

function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card size="sm" className="min-w-0 gap-1 px-4">
      <p className="eyebrow">{label}</p>
      <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint ? <p className="text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </Card>
  );
}

function EmptyBlock({ children }: { children: string }) {
  return <p className="text-muted-foreground text-sm leading-6">{children}</p>;
}

function RateCell({ value, kind }: { value: number | null; kind: 'conversion' | 'perVisit' }) {
  if (value === null) {
    return <span className="text-muted-foreground">No visits yet</span>;
  }
  return (
    <span className="font-mono tabular-nums">
      {kind === 'conversion' ? formatDashboardRate(value) : formatDashboardPerVisit(value)}
    </span>
  );
}

export function DashboardView({ staging, metrics }: { staging: boolean; metrics: DashboardMetrics }) {
  return (
    <LibraryLayout
      section="studio"
      staging={staging}
      title={<PageTitle>Studio</PageTitle>}
      right={
        <section className="flex flex-col gap-3 p-4">
          <SectionHeader
            title="Studio dashboard"
            description="Totals come from the numbers you type on each posting log entry. Nothing is charged or synced from a storefront."
          />
          <div className="flex flex-col gap-2">
            <FieldRow label="Live" layout="split">
              <span className="block text-right font-mono text-sm tabular-nums">
                {metrics.livePublicationCount}
              </span>
            </FieldRow>
            <FieldRow label="Paid orders" layout="split">
              <span className="block text-right font-mono text-sm tabular-nums">{metrics.paidOrders}</span>
            </FieldRow>
          </div>
        </section>
      }
    >
      <main className="library-page">
        <p className="max-w-xl text-sm leading-6 text-muted-foreground">
          Numbers you type in the posting log for the selling side of your art. Open an entry to update
          visits, orders, fees, and net — the dashboard only adds those up.
        </p>

        {metrics.empty ? (
          <section className="empty-state">
            <SectionHeader title="No posting log entries yet" />
            <EmptyBlock>
              When you track a Gumroad, Etsy, or promo listing in the posting log, net revenue, orders, and
              conversion show up here. Until then every total stays blank — nothing is invented.
            </EmptyBlock>
            <Button asChild variant="outline" size="comfortable" className="mt-1 w-fit">
              <Link to="/posting-log">Open Posting log</Link>
            </Button>
          </section>
        ) : (
          <>
            <section className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Net revenue · 30 days"
                value={formatDashboardMoney(metrics.netRevenueLast30DaysCents)}
                hint="Sum of entered net on posting log entries with a posted date in the last 30 days."
              />
              <MetricCard
                label="Net revenue · all time"
                value={formatDashboardMoney(metrics.netRevenueAllTimeCents)}
                hint="Sum of entered net across every entry. — means no net was entered."
              />
              <MetricCard
                label="Paid orders"
                value={String(metrics.paidOrders)}
                hint="Sum of entered orders."
              />
              <MetricCard
                label="Live entries"
                value={String(metrics.livePublicationCount)}
                hint="Posting log entries you marked Live."
              />
            </section>

            <section className="flex min-w-0 flex-col gap-3">
              <SectionHeader
                title="Conversion per entry"
                description="Orders ÷ visits. Empty when visits are 0."
              />
              <ul className="surface-group divide-y divide-hairline">
                {metrics.publicationConversions.map((row) => (
                  <li
                    key={row.publicationId}
                    className="flex min-w-0 flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="min-w-0">
                      <Link
                        to={row.href}
                        className="text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        {row.channel}
                      </Link>
                      <p className="text-muted-foreground truncate text-xs">{row.label}</p>
                    </div>
                    <p className="text-muted-foreground shrink-0 text-sm">
                      <span className="font-mono tabular-nums">{row.orders}</span> /{' '}
                      <span className="font-mono tabular-nums">{row.visits}</span>
                      {' · '}
                      <RateCell value={row.conversion} kind="conversion" />
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="flex min-w-0 flex-col gap-3">
              <SectionHeader
                title="By offer"
                description="Net revenue and orders per visit for entries linked to an offer (or a promo’s target offer)."
              />
              {metrics.byOffer.length === 0 ? (
                <EmptyBlock>No entries are linked to an offer yet.</EmptyBlock>
              ) : (
                <ul className="surface-group divide-y divide-hairline">
                  {metrics.byOffer.map((row) => (
                    <li
                      key={row.offerId}
                      className="flex min-w-0 flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <Link
                        to={offerPath(row.offerId)}
                        className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        {row.name}
                      </Link>
                      <p className="text-muted-foreground shrink-0 text-sm">
                        {formatDashboardMoney(row.netCents)} ·{' '}
                        <span className="font-mono tabular-nums">{row.orders}</span> orders ·{' '}
                        <RateCell value={row.ordersPerVisit} kind="perVisit" /> / visit
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="flex min-w-0 flex-col gap-3">
              <SectionHeader
                title="By collection"
                description="Revenue and conversion for entries whose artwork sits in the collection."
              />
              {metrics.byCollection.length === 0 ? (
                <EmptyBlock>No collections yet. Create one to attribute posting log numbers.</EmptyBlock>
              ) : (
                <ul className="surface-group divide-y divide-hairline">
                  {metrics.byCollection.map((row) => (
                    <li
                      key={row.collectionId}
                      className="flex min-w-0 flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <Link
                        to={collectionPath(row.collectionId)}
                        className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        {row.name}
                      </Link>
                      <p className="text-muted-foreground shrink-0 text-sm">
                        {formatDashboardMoney(row.netCents)} ·{' '}
                        <RateCell value={row.conversion} kind="conversion" />
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="flex min-w-0 flex-col gap-3">
              <SectionHeader
                title="Orders by referral tag"
                description="From sale and promo entries that carry a referral or UTM tag."
              />
              {metrics.byReferral.length === 0 ? (
                <EmptyBlock>No referral tags entered on posting log entries yet.</EmptyBlock>
              ) : (
                <ul className="surface-group divide-y divide-hairline">
                  {metrics.byReferral.map((row) => (
                    <li key={row.tag} className="flex min-w-0 items-center justify-between gap-4 px-4 py-3">
                      <p className="min-w-0 truncate font-mono text-sm">{row.tag}</p>
                      <p className="text-muted-foreground shrink-0 text-sm">
                        <span className="font-mono tabular-nums">{row.orders}</span> orders ·{' '}
                        <span className="font-mono tabular-nums">{row.publicationCount}</span>{' '}
                        {row.publicationCount === 1 ? 'entry' : 'entries'}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <section className="flex min-w-0 flex-wrap gap-2">
          <Button asChild variant="outline" size="comfortable">
            <Link to="/artworks">Artworks</Link>
          </Button>
          <Button asChild variant="outline" size="comfortable">
            <Link to="/collections">Collections</Link>
          </Button>
          <Button asChild variant="outline" size="comfortable">
            <Link to="/offers">Offers</Link>
          </Button>
          <Button asChild variant="outline" size="comfortable">
            <Link to="/posting-log">Posting log</Link>
          </Button>
          <Button asChild variant="outline" size="comfortable">
            <Link to="/campaigns">Campaigns</Link>
          </Button>
        </section>
      </main>
    </LibraryLayout>
  );
}
