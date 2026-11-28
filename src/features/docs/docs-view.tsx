import { RollsShell } from '@features/rolls/components/rolls-shell';
import { BookOpen, GraduationCap } from 'lucide-react';
import { Link } from 'react-router';
import { MarkdownDoc } from './components/markdown-doc';
import { IN_APP_DOCS, type InAppDocKey } from './in-app-docs';

const learnLinkClass =
  'flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent aria-[current=page]:bg-accent';

function LearnPanel({ current }: { current: InAppDocKey }) {
  return (
    <section className="flex flex-col gap-3 p-4">
      <h2 className="text-sm font-medium">Learn</h2>
      <nav aria-label="Learn" className="flex flex-col gap-1">
        <Link to="/docs" className={learnLinkClass} aria-current={current === 'docs' ? 'page' : undefined}>
          <BookOpen aria-hidden="true" className="size-4" />
          Docs
        </Link>
        <Link
          to="/guides"
          className={learnLinkClass}
          aria-current={current === 'guides' ? 'page' : undefined}
        >
          <GraduationCap aria-hidden="true" className="size-4" />
          Guides
        </Link>
      </nav>
      <p className="text-muted-foreground px-2 text-xs">
        More pages are landing in follow-up tickets. Only the docs written for the app appear here.
      </p>
    </section>
  );
}

export function DocsView({ doc, staging }: { doc: InAppDocKey; staging: boolean }) {
  const page = IN_APP_DOCS[doc];
  return (
    <RollsShell section={doc} starred={false} staging={staging} right={<LearnPanel current={doc} />}>
      <main className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
        <article className="mx-auto w-full min-w-0 max-w-3xl">
          <MarkdownDoc source={page.source} />
        </article>
      </main>
    </RollsShell>
  );
}
