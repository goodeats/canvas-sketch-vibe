import { toString as mdastToString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import { slugifyHeading } from './heading-slug';

type HeadingNode = {
  depth: number;
  data?: {
    hProperties?: Record<string, unknown>;
  };
};

/**
 * Stamp stable `id`s onto h2/h3 in the mdast so react-markdown renders them
 * without mutable counters during React render (SSR/hydration safe).
 */
export function remarkHeadingIds() {
  return (tree: unknown) => {
    const used = new Map<string, number>();
    visit(tree as never, 'heading', (node: HeadingNode) => {
      if (node.depth !== 2 && node.depth !== 3) {
        return;
      }
      const text = mdastToString(node).trim();
      const base = slugifyHeading(text);
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      const id =
        count === 0 ? (base.length > 0 ? base : 'section') : `${base.length > 0 ? base : 'section'}-${count}`;
      node.data ??= {};
      node.data.hProperties = { ...node.data.hProperties, id };
    });
  };
}
