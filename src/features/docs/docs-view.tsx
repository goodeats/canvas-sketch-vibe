import { RollsShell } from '@features/rolls/components/rolls-shell';
import { BookOpen, BookOpenText, Compass, GraduationCap, Layers } from 'lucide-react';
import { Link } from 'react-router';
import { MarkdownDoc } from './components/markdown-doc';
import { IN_APP_DOCS, type InAppDocKey } from './in-app-docs';

const learnLinkClass =
  'flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent aria-[current=page]:bg-accent';

const learnItems = [
  { key: 'docs', to: '/docs', label: 'Docs', icon: BookOpen },
  { key: 'gettingStarted', to: '/docs/getting-started', label: 'Getting started', icon: Compass },
  { key: 'glossary', to: '/docs/glossary', label: 'Glossary', icon: BookOpenText },
  { key: 'techStack', to: '/docs/tech-stack', label: 'Tech stack', icon: Layers },
  { key: 'guides', to: '/guides', label: 'Guides', icon: GraduationCap }
] as const satisfies ReadonlyArray<{
  key: InAppDocKey;
  to: string;
  label: string;
  icon: typeof BookOpen;
}>;

const guideDocKeys: ReadonlyArray<InAppDocKey> = [
  'guides',
  'guideFirstImage',
  'guideConnectMcp',
  'guideExportAndPrint'
];

function isGuideDoc(doc: InAppDocKey) {
  return guideDocKeys.includes(doc);
}

function LearnPanel({ current }: { current: InAppDocKey }) {
  return (
    <section className="flex flex-col gap-3 p-4">
      <h2 className="text-sm font-medium">Learn</h2>
      <nav aria-label="Learn" className="flex flex-col gap-1">
        {learnItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.key}
              to={item.to}
              className={learnLinkClass}
              aria-current={current === item.key ? 'page' : undefined}
            >
              <Icon aria-hidden="true" className="size-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </section>
  );
}

export function DocsView({ doc, staging }: { doc: InAppDocKey; staging: boolean }) {
  const page = IN_APP_DOCS[doc];
  return (
    <RollsShell
      section={isGuideDoc(doc) ? 'guides' : 'docs'}
      starred={false}
      staging={staging}
      right={<LearnPanel current={isGuideDoc(doc) ? 'guides' : doc} />}
    >
      <main className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
        <article className="mx-auto w-full min-w-0 max-w-3xl">
          <MarkdownDoc source={page.source} images={page.images} />
        </article>
      </main>
    </RollsShell>
  );
}
