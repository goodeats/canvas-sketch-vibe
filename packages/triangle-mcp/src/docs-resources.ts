import { IN_APP_DOC_FILES, type InAppDocKey } from '../../../shared/docs/in-app-doc-files.js';
import inAppDocMarkdown from '../../../shared/docs/in-app-doc-markdown.json' with { type: 'json' };

/** MCP resource URI prefix for the same how-it-works Markdown the app renders. */
export const DOCS_RESOURCE_PREFIX = 'triangle://docs/';

export type DocsResource = {
  key: InAppDocKey;
  slug: string;
  title: string;
  route: string;
  file: string;
};

const markdownByFile = inAppDocMarkdown as Record<string, string>;

export const DOCS_RESOURCES: ReadonlyArray<DocsResource> = (
  Object.keys(IN_APP_DOC_FILES) as InAppDocKey[]
).map((key) => ({ key, ...IN_APP_DOC_FILES[key] }));

const bySlug = new Map(DOCS_RESOURCES.map((doc) => [doc.slug, doc]));

export function docResourceUri(slug: string): string {
  return `${DOCS_RESOURCE_PREFIX}${slug}`;
}

/** Markdown for an allowlisted doc slug, or `undefined` when the slug is not exposed. */
export function readDocMarkdown(slug: string): string | undefined {
  const doc = bySlug.get(slug);
  if (!doc) return undefined;
  const markdown = markdownByFile[doc.file];
  if (markdown === undefined) {
    throw new Error(`missing in-app doc snapshot for ${doc.file}; run npm run sync:doc-markdown`);
  }
  return markdown;
}
