import { RollsShell } from '@features/rolls/components/rolls-shell';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function DashboardView({ staging }: { staging: boolean }) {
  return (
    <RollsShell
      section="studio"
      starred={false}
      staging={staging}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Studio</h2>
          <p className="text-muted-foreground text-sm leading-6">
            Artworks, Collections, Offers, and Publications are live. Dashboard metrics follow.
          </p>
        </section>
      }
    >
      <main className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Studio</h1>
          <Badge variant="secondary">In progress</Badge>
        </div>
        <p className="text-muted-foreground max-w-xl text-sm leading-6">
          Studio is where you manage the selling side of your art. Start with the artwork catalog: every roll
          is there with its provenance, plus curation notes and file variants you enter by hand. Group pieces
          into collections, pack them into offers, then track channel listings and promos in Publications.
          Your rolls, stars, and exports keep working exactly as they do today.
        </p>
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="text-sm font-medium">Artworks</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Browse the sell-side catalog, add copyright and authorship notes, and record the files you have
            made from each piece.
          </p>
          <Button asChild variant="outline" className="mt-3 min-h-11">
            <Link to="/artworks">Open Artworks</Link>
          </Button>
        </div>
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="text-sm font-medium">Collections</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Group rolls into theme and palette series. Enter tags and SEO keywords by hand, and assign as many
            artworks as you like.
          </p>
          <Button asChild variant="outline" className="mt-3 min-h-11">
            <Link to="/collections">Open Collections</Link>
          </Button>
        </div>
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="text-sm font-medium">Offers</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Build sellable packs from one or more artworks. Enter format, license, size set, optional
            compliance status, and a base price by hand — nothing is charged in the app.
          </p>
          <Button asChild variant="outline" className="mt-3 min-h-11">
            <Link to="/offers">Open Offers</Link>
          </Button>
        </div>
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="text-sm font-medium">Publications</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Track Gumroad, Etsy, X, and print-shop listings by hand — price, fees, net, visits, and promo
            tags. No storefront sync or checkout.
          </p>
          <Button asChild variant="outline" className="mt-3 min-h-11">
            <Link to="/publications">Open Publications</Link>
          </Button>
        </div>
      </main>
    </RollsShell>
  );
}
