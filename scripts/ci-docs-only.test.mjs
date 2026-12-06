import { describe, expect, it } from 'vitest';
import { isDocsOnlyChange, isOperatorDocsPath } from './ci-docs-only.mjs';

describe('isOperatorDocsPath', () => {
  it('matches operator plan and shipping docs', () => {
    expect(isOperatorDocsPath('docs/plans/deployment.md')).toBe(true);
    expect(isOperatorDocsPath('docs/shipping.md')).toBe(true);
    expect(isOperatorDocsPath('docs/tech-decisions.md')).toBe(true);
    expect(isOperatorDocsPath('docs/agent-access.md')).toBe(true);
  });

  it('rejects in-app docs, glossary, and app code', () => {
    expect(isOperatorDocsPath('docs/web/glossary.md')).toBe(false);
    expect(isOperatorDocsPath('docs/guides/first-image/README.md')).toBe(false);
    expect(isOperatorDocsPath('docs/glossary.md')).toBe(false);
    expect(isOperatorDocsPath('docs/recipes.md')).toBe(false);
    expect(isOperatorDocsPath('src/app.tsx')).toBe(false);
    expect(isOperatorDocsPath('.github/workflows/ci.yml')).toBe(false);
  });
});

describe('isDocsOnlyChange', () => {
  it('is true only when every path is operator docs', () => {
    expect(isDocsOnlyChange(['docs/shipping.md', 'docs/plans/deployment.md'])).toBe(true);
    expect(isDocsOnlyChange(['docs/shipping.md', 'src/x.ts'])).toBe(false);
    expect(isDocsOnlyChange([])).toBe(false);
  });
});
