import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IN_APP_DOC_FILES } from './in-app-doc-files.js';
import inAppDocMarkdown from './in-app-doc-markdown.json' with { type: 'json' };

const root = process.cwd();
const markdownByFile = inAppDocMarkdown as Record<string, string>;
const docs = Object.values(IN_APP_DOC_FILES);

describe('in-app doc markdown snapshot', () => {
  it('contains exactly the allowlisted files with their committed bytes', () => {
    expect(Object.keys(markdownByFile).sort()).toEqual(docs.map((doc) => doc.file).sort());
    for (const doc of docs) {
      expect(markdownByFile[doc.file], doc.file).toBe(readFileSync(join(root, doc.file), 'utf8'));
    }
  });

  it('uses unique MCP slugs and app routes', () => {
    expect(new Set(docs.map((doc) => doc.slug)).size).toBe(docs.length);
    expect(new Set(docs.map((doc) => doc.route)).size).toBe(docs.length);
  });

  it('keeps operator docs out of the allowlist', () => {
    for (const doc of docs) {
      expect(doc.file, doc.file).not.toMatch(/^docs\/(plans|agent-|ops-|shipping|tech-decisions)/);
      expect(doc.file, doc.file).not.toContain('.cursor/skills');
    }
  });
});
