/**
 * Regenerates `shared/docs/in-app-doc-markdown.json` from the allowlisted
 * Markdown in `IN_APP_DOC_FILES`.
 *
 * The app and the MCP server both read the snapshot, so the hosted MCP runtime
 * does not need a `docs/` tree in the image. Run after editing `docs/web/` or a
 * guide article: `npm run sync:doc-markdown`. `in-app-doc-markdown.test.ts`
 * fails when the committed snapshot drifts.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IN_APP_DOC_FILES } from '../shared/docs/in-app-doc-files.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = join(root, 'shared', 'docs', 'in-app-doc-markdown.json');

const markdown: Record<string, string> = {};
const slugs = new Set<string>();
for (const doc of Object.values(IN_APP_DOC_FILES)) {
  if (slugs.has(doc.slug)) throw new Error(`duplicate MCP docs slug: ${doc.slug}`);
  slugs.add(doc.slug);
  markdown[doc.file] = readFileSync(join(root, doc.file), 'utf8');
}

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(markdown, null, 2)}\n`);
console.log(`Wrote ${outputPath}`);
