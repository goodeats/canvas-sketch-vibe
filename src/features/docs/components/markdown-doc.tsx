import type { Components } from 'react-markdown';
import Markdown from 'react-markdown';
import { Link } from 'react-router';
import remarkGfm from 'remark-gfm';
import { remarkHeadingIds } from '../remark-heading-ids';

const linkClass = 'font-medium underline underline-offset-4 hover:text-muted-foreground';

/** Tailwind styles for the small set of Markdown the in-app docs use. */
const components: Components = {
  h1: ({ children }) => <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>,
  h2: ({ children, id }) => (
    <h2 id={id} className="mt-8 scroll-mt-24 text-lg font-semibold tracking-tight">
      {children}
    </h2>
  ),
  h3: ({ children, id }) => (
    <h3 id={id} className="mt-6 scroll-mt-24 text-base font-semibold">
      {children}
    </h3>
  ),
  p: ({ children }) => <p className="text-sm leading-6">{children}</p>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5 text-sm leading-6">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5 text-sm leading-6">{children}</ol>,
  li: ({ children }) => <li className="pl-1">{children}</li>,
  a: ({ href, children }) => {
    const target = href ?? '';
    if (target.startsWith('/')) {
      return (
        <Link to={target} className={linkClass}>
          {children}
        </Link>
      );
    }
    return (
      <a href={target} className={linkClass} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => (
    <img src={src ?? ''} alt={alt ?? ''} loading="lazy" className="w-full rounded-lg border object-contain" />
  ),
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  code: ({ children }) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{children}</code>,
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-5">{children}</pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 pl-4 text-sm text-muted-foreground italic">{children}</blockquote>
  ),
  hr: () => <hr className="my-6 border-border" />,
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-muted/60 text-left">{children}</thead>,
  th: ({ children }) => <th className="border-b px-3 py-2 font-medium">{children}</th>,
  td: ({ children }) => <td className="border-b px-3 py-2 align-top last:border-b-0">{children}</td>
};

export function MarkdownDoc({ source, images }: { source: string; images?: Record<string, string> }) {
  const componentsWithImages: Components = images
    ? {
        ...components,
        img: ({ src, alt }) => (
          <img
            src={images[src ?? ''] ?? src ?? ''}
            alt={alt ?? ''}
            loading="lazy"
            className="w-full rounded-lg border object-contain"
          />
        )
      }
    : components;

  return (
    <div className="flex flex-col gap-4">
      <Markdown remarkPlugins={[remarkGfm, remarkHeadingIds]} components={componentsWithImages}>
        {source}
      </Markdown>
    </div>
  );
}
