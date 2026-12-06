import { RollsShell } from '@features/rolls/components/rolls-shell';
import { ROLLS_PATH, STARRED_ROLLS_PATH } from '@shared/rolls/feed';
import { SAVED_DESIGNS_PATH } from '@shared/saved-designs';
import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  FlaskConical,
  GraduationCap,
  Images,
  Layers,
  LayoutDashboard,
  Link2,
  Megaphone,
  Package,
  Palette,
  PenTool,
  Star,
  SwatchBook
} from 'lucide-react';
import { Link } from 'react-router';
import type { AppPanelsLayout } from '@/components/layout/app-panels';

export type HomeCounts = {
  rolls: number;
  starred: number;
  shares: number;
  savedDesigns: number;
  artworks: number;
  collections: number;
  offers: number;
  publications: number;
  campaigns: number;
};

type HomeLink = {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  count?: number;
};

const libraryLinks = (counts: HomeCounts): HomeLink[] => [
  {
    to: ROLLS_PATH,
    label: 'Recent rolls',
    description: 'Newest saved rolls first.',
    icon: Images,
    count: counts.rolls
  },
  {
    to: STARRED_ROLLS_PATH,
    label: 'Starred',
    description: 'Keepers you marked with a star.',
    icon: Star,
    count: counts.starred
  },
  {
    to: '/shares',
    label: 'Shared',
    description: 'Unlisted public links.',
    icon: Link2,
    count: counts.shares
  },
  {
    to: SAVED_DESIGNS_PATH,
    label: 'Saved designs',
    description: 'Named palettes for Lab.',
    icon: SwatchBook,
    count: counts.savedDesigns
  }
];

const createLinks: HomeLink[] = [
  {
    to: '/lab',
    label: 'Lab',
    description: 'Make and preview a roll.',
    icon: PenTool
  }
];

const studioLinks = (counts: HomeCounts): HomeLink[] => [
  {
    to: '/dashboard',
    label: 'Studio',
    description: 'Publication metrics and selling overview.',
    icon: LayoutDashboard
  },
  {
    to: '/artworks',
    label: 'Artworks',
    description: 'Every roll as a catalog item.',
    icon: Palette,
    count: counts.artworks
  },
  {
    to: '/collections',
    label: 'Collections',
    description: 'Groups of artworks.',
    icon: Layers,
    count: counts.collections
  },
  {
    to: '/offers',
    label: 'Offers',
    description: 'Products tied to artworks.',
    icon: Package,
    count: counts.offers
  },
  {
    to: '/publications',
    label: 'Publications',
    description: 'Listings and promo links.',
    icon: Megaphone,
    count: counts.publications
  },
  {
    to: '/campaigns',
    label: 'Campaigns',
    description: 'Variant experiments.',
    icon: FlaskConical,
    count: counts.campaigns
  }
];

const learnLinks: HomeLink[] = [
  {
    to: '/docs',
    label: 'Docs',
    description: 'How the app and engine fit together.',
    icon: BookOpen
  },
  {
    to: '/guides',
    label: 'Guides',
    description: 'Walkthroughs with real rolls.',
    icon: GraduationCap
  }
];

function LinkRow({ item }: { item: HomeLink }) {
  const Icon = item.icon;
  return (
    <li className="min-w-0">
      <Link
        to={item.to}
        className="hover:bg-muted/60 focus-visible:ring-ring/50 flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-3 py-2 outline-none focus-visible:ring-3"
      >
        <Icon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{item.label}</span>
          <span className="text-muted-foreground block truncate text-xs leading-5">{item.description}</span>
        </span>
        {item.count !== undefined ? (
          <span className="font-mono text-sm tabular-nums">{item.count}</span>
        ) : null}
      </Link>
    </li>
  );
}

function LinkGroup({ title, items }: { title: string; items: HomeLink[] }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className="text-sm font-medium">{title}</h2>
      <ul className="divide-border divide-y rounded-xl ring-1 ring-foreground/10">
        {items.map((item) => (
          <LinkRow key={item.to} item={item} />
        ))}
      </ul>
    </section>
  );
}

export function HomeDashboard({
  staging,
  counts,
  layout = 'auto'
}: {
  staging: boolean;
  counts: HomeCounts;
  layout?: AppPanelsLayout;
}) {
  return (
    <RollsShell
      section="home"
      starred={false}
      staging={staging}
      layout={layout}
      headerTitle={<h1 className="min-w-0 truncate font-semibold text-lg tracking-tight">Home</h1>}
    >
      <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
        <p className="text-muted-foreground max-w-xl text-sm leading-6">
          Counts come from rolls, shares, saved designs, and studio lists already in the app. Open a
          destination to keep working.
        </p>
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
          <LinkGroup title="Library" items={libraryLinks(counts)} />
          <LinkGroup title="Create" items={createLinks} />
          <LinkGroup title="Studio" items={studioLinks(counts)} />
          <LinkGroup title="Learn" items={learnLinks} />
        </div>
      </main>
    </RollsShell>
  );
}
