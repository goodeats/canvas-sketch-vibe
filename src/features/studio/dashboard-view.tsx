import { RollsShell } from '@features/rolls/components/rolls-shell';
import { collectionPath } from '@shared/studio/collections';
import {
  type DashboardMetrics,
  formatDashboardMoney,
  formatDashboardPerVisit,
  formatDashboardRate
} from '@shared/studio/dashboard-metrics';
import { offerPath } from '@shared/studio/offers';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="bg-card flex min-w-0 flex-col gap-1 rounded-xl p-4 ring-1 ring-foreground/10">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
      <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint ? <p className="text-muted-foreground text-xs leading-5">{hint}</p> : null}
    </div>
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
    <RollsShell
      section="studio"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Studio dashboard</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Totals come from the numbers you type on each publication. Nothing is charged or synced from a
            storefront.
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Live</dt>
            <dd className="text-right font-mono tabular-nums">{metrics.livePublicationCount}</dd>
            <dt className="text-muted-foreground">Paid orders</dt>
            <dd className="text-right font-mono tabular-nums">{metrics.paidOrders}</dd>
          </dl>
        </section>
      }
    >
      <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Studio</h1>
          <p className="text-muted-foreground max-w-xl text-sm leading-6">
            Hand-entered publication metrics for the selling side of your art. Open a publication to update
            visits, orders, fees, and net — the dashboard only adds those up.
          </p>
        </div>

        {metrics.empty ? (
          <section className="rounded-xl border border-dashed p-4 md:p-6">
            <h2 className="text-sm font-medium">No publications yet</h2>
            <EmptyBlock>
              When you track a Gumroad, Etsy, or promo listing under Publications, net revenue, orders, and
              conversion show up here. Until then every total stays blank — nothing is invented.
            </EmptyBlock>
            <Button asChild variant="outline" className="mt-3 min-h-11">
              <Link to="/publications">Open Publications</Link>
            </Button>
          </section>
        ) : (
          <>
            <section className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Net revenue · 30 days"
                value={formatDashboardMoney(metrics.netRevenueLast30DaysCents)}
                hint="Sum of entered net on publications with a published date in the last 30 days."
              />
              <MetricCard
                label="Net revenue · all time"
                value={formatDashboardMoney(metrics.netRevenueAllTimeCents)}
                hint="Sum of entered net across every publication. — means no net was entered."
              />
              <MetricCard
                label="Paid orders"
                value={String(metrics.paidOrders)}
                hint="Sum of entered orders."
              />
              <MetricCard
                label="Live publications"
                value={String(metrics.livePublicationCount)}
                hint="Publications with status live."
              />
            </section>

            <section className="flex min-w-0 flex-col gap-3">
              <div>
                <h2 className="text-sm font-medium">Conversion per publication</h2>
                <p className="text-muted-foreground text-sm leading-6">
                  Orders ÷ visits. Empty when visits are 0.
                </p>
              </div>
              <ul className="divide-border divide-y rounded-xl ring-1 ring-foreground/10">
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
              <div>
                <h2 className="text-sm font-medium">By offer</h2>
                <p className="text-muted-foreground text-sm leading-6">
                  Net revenue and orders per visit for publications linked to an offer (or a promo’s target
                  offer).
                </p>
              </div>
              {metrics.byOffer.length === 0 ? (
                <EmptyBlock>No publications are linked to an offer yet.</EmptyBlock>
              ) : (
                <ul className="divide-border divide-y rounded-xl ring-1 ring-foreground/10">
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
              <div>
                <h2 className="text-sm font-medium">By collection</h2>
                <p className="text-muted-foreground text-sm leading-6">
                  Revenue and conversion for publications whose artwork sits in the collection.
                </p>
              </div>
              {metrics.byCollection.length === 0 ? (
                <EmptyBlock>No collections yet. Create one to attribute publication metrics.</EmptyBlock>
              ) : (
                <ul className="divide-border divide-y rounded-xl ring-1 ring-foreground/10">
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
              <div>
                <h2 className="text-sm font-medium">Orders by referral tag</h2>
                <p className="text-muted-foreground text-sm leading-6">
                  From sale and promo publications that carry a referral or UTM tag.
                </p>
              </div>
              {metrics.byReferral.length === 0 ? (
                <EmptyBlock>No referral tags entered on publications yet.</EmptyBlock>
              ) : (
                <ul className="divide-border divide-y rounded-xl ring-1 ring-foreground/10">
                  {metrics.byReferral.map((row) => (
                    <li key={row.tag} className="flex min-w-0 items-center justify-between gap-4 px-4 py-3">
                      <p className="min-w-0 truncate font-mono text-sm">{row.tag}</p>
                      <p className="text-muted-foreground shrink-0 text-sm">
                        <span className="font-mono tabular-nums">{row.orders}</span> orders ·{' '}
                        <span className="font-mono tabular-nums">{row.publicationCount}</span> pubs
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <section className="flex min-w-0 flex-wrap gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/artworks">Artworks</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/collections">Collections</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/offers">Offers</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/publications">Publications</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/campaigns">Campaigns</Link>
          </Button>
        </section>
      </main>
    </RollsShell>
  );
}
