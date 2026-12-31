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
  Star,
  SwatchBook
} from 'lucide-react';
import { Link } from 'react-router';
import type { AppPanelsLayout } from '@/components/layout/app-panels';
import { LibraryLayout } from '@/components/layout/library-layout';
import { Button } from '@/components/ui/button';
import { PageTitle, SectionHeader } from '@/components/ui/section-header';

type HomeLink = {
  to: string;
  label: string;
  icon: LucideIcon;
};

const libraryLinks: HomeLink[] = [
  {
    to: ROLLS_PATH,
    label: 'Recent rolls',
    icon: Images
  },
  {
    to: STARRED_ROLLS_PATH,
    label: 'Starred',
    icon: Star
  },
  {
    to: '/shares',
    label: 'Shared',
    icon: Link2
  },
  {
    to: SAVED_DESIGNS_PATH,
    label: 'Saved designs',
    icon: SwatchBook
  }
];

const studioLinks: HomeLink[] = [
  {
    to: '/dashboard',
    label: 'Studio',
    icon: LayoutDashboard
  },
  {
    to: '/artworks',
    label: 'Artworks',
    icon: Palette
  },
  {
    to: '/collections',
    label: 'Collections',
    icon: Layers
  },
  {
    to: '/offers',
    label: 'Offers',
    icon: Package
  },
  {
    to: '/publications',
    label: 'Publications',
    icon: Megaphone
  },
  {
    to: '/campaigns',
    label: 'Campaigns',
    icon: FlaskConical
  }
];

const learnLinks: HomeLink[] = [
  {
    to: '/docs',
    label: 'Docs',
    icon: BookOpen
  },
  {
    to: '/guides',
    label: 'Guides',
    icon: GraduationCap
  }
];

function LinkRow({ item }: { item: HomeLink }) {
  const Icon = item.icon;
  return (
    <li className="min-w-0">
      <Link
        to={item.to}
        className="flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-3 py-2 outline-none hover:bg-state-hover focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Icon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{item.label}</span>
        </span>
      </Link>
    </li>
  );
}

function LinkGroup({ title, items }: { title: string; items: HomeLink[] }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <SectionHeader title={title} />
      <ul className="surface-group divide-y divide-hairline">
        {items.map((item) => (
          <LinkRow key={item.to} item={item} />
        ))}
      </ul>
    </section>
  );
}

export function HomeDashboard({
  staging,
  recent,
  layout = 'auto'
}: {
  staging: boolean;
  recent: { id: string; recipe: string; seed: string; src: string }[];
  layout?: AppPanelsLayout;
}) {
  return (
    <LibraryLayout section="home" staging={staging} layout={layout} title={<PageTitle>Home</PageTitle>}>
      <main className="library-page @container">
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-tight">
              {recent.length ? 'Recent rolls' : 'Create your first sketch'}
            </h2>
            <div className="flex gap-2">
              <Button asChild size="comfortable" className="text-primary-foreground!">
                <Link to="/new">New sketch</Link>
              </Button>
              <Button asChild variant="outline" size="comfortable">
                <Link to="/lab">Open Lab</Link>
              </Button>
            </div>
          </div>
          {recent.length ? (
            <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3">
              {recent.map(({ id, recipe, seed, src }, index) => (
                <Link
                  key={id}
                  to={`/rolls/${id}`}
                  className={`flex items-center justify-center rounded-lg bg-muted focus-visible:ring-2 focus-visible:ring-ring ${index === 0 ? 'col-span-2 h-64 @2xl:row-span-2 @2xl:h-auto @2xl:min-h-96' : 'h-36 @2xl:h-48'}`}
                >
                  <img
                    src={src}
                    alt={`${recipe}, seed ${seed}`}
                    className="size-full rounded-lg object-contain @2xl:max-h-[25rem]"
                  />
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Save a roll in Lab to see it here.</p>
          )}
        </section>
        <div className="grid min-w-0 gap-6 @2xl:grid-cols-3">
          <LinkGroup title="Library" items={libraryLinks} />
          <LinkGroup title="Studio" items={studioLinks} />
          <LinkGroup title="Learn" items={learnLinks} />
        </div>
      </main>
    </LibraryLayout>
  );
}
