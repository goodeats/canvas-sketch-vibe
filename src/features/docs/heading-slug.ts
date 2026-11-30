/**
 * Stable heading slugs for in-app Markdown docs.
 * Visible heading text is unchanged; only `id` attributes use these values.
 */

export type DocHeading = {
  depth: 2 | 3;
  text: string;
  id: string;
};

/** GitHub-style slug: lowercase, strip most punctuation, spaces → hyphens. */
export function slugifyHeading(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function uniqueSlug(base: string, used: Map<string, number>): string {
  const count = used.get(base) ?? 0;
  used.set(base, count + 1);
  if (count === 0) {
    return base.length > 0 ? base : 'section';
  }
  const suffix = `-${count}`;
  return base.length > 0 ? `${base}${suffix}` : `section${suffix}`;
}

/** Flatten react-markdown children into plain text for slug generation. */
export function plainHeadingText(children: unknown): string {
  if (children == null || typeof children === 'boolean') {
    return '';
  }
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map(plainHeadingText).join('');
  }
  if (typeof children === 'object' && children !== null && 'props' in children) {
    const props = (children as { props?: { children?: unknown } }).props;
    return plainHeadingText(props?.children);
  }
  return '';
}

/**
 * Collect h2/h3 headings from Markdown source with the same slug rules as
 * `MarkdownDoc`, skipping fenced code blocks.
 */
export function extractMarkdownHeadings(source: string): DocHeading[] {
  const headings: DocHeading[] = [];
  const used = new Map<string, number>();
  let inFence = false;

  for (const line of source.split('\n')) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }

    const match = /^(#{2,3})\s+(.+?)\s*$/.exec(line);
    if (!match) {
      continue;
    }

    const depth = match[1].length as 2 | 3;
    const text = match[2].replace(/\s+#+\s*$/, '').trim();
    if (!text) {
      continue;
    }

    const id = uniqueSlug(slugifyHeading(text), used);
    headings.push({ depth, text, id });
  }

  return headings;
}
