/**
 * The allowlist of Markdown that may render in the app.
 *
 * The page never reads files from disk in the browser: `in-app-doc-markdown.json`
 * is a snapshot generated from the same `docs/web/*.md` and
 * `docs/guides/<guide>/README.md` files by `npm run sync:doc-markdown`. The MCP server
 * serves that snapshot too, so both surfaces show identical bytes. Operator docs
 * (`docs/plans`, `docs/agent-*`, `docs/ops-*`, `docs/shipping.md`,
 * `docs/tech-decisions.md`) deliberately stay outside `IN_APP_DOC_FILES` and can
 * never be requested as an in-app route or MCP resource.
 */

import { IN_APP_DOC_FILES, type InAppDocKey } from '@shared/docs/in-app-doc-files';
import inAppDocMarkdown from '@shared/docs/in-app-doc-markdown.json';
import { guideImages } from './guide-images';

export type InAppDoc = {
  title: string;
  source: string;
  images?: Record<string, string>;
};

const markdownByFile = inAppDocMarkdown as Record<string, string>;

const IN_APP_DOC_IMAGES: Partial<Record<InAppDocKey, Record<string, string>>> = {
  guideFirstImage: guideImages('first-image')
};

function sourceFor(file: string): string {
  const source = markdownByFile[file];
  if (source === undefined) {
    throw new Error(`In-app doc ${file} is missing; run npm run sync:doc-markdown`);
  }
  return source;
}

function buildDoc(key: InAppDocKey): InAppDoc {
  const { title, file } = IN_APP_DOC_FILES[key];
  const images = IN_APP_DOC_IMAGES[key];
  return images ? { title, source: sourceFor(file), images } : { title, source: sourceFor(file) };
}

export const IN_APP_DOCS = Object.fromEntries(
  (Object.keys(IN_APP_DOC_FILES) as InAppDocKey[]).map((key) => [key, buildDoc(key)])
) as Record<InAppDocKey, InAppDoc>;

export type { InAppDocKey };
