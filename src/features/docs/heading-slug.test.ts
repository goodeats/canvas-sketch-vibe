import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractMarkdownHeadings, plainHeadingText, slugifyHeading } from './heading-slug';

describe('heading-slug', () => {
  it('slugifies headings without changing the source text semantics', () => {
    expect(slugifyHeading('The one-minute version')).toBe('the-one-minute-version');
    expect(slugifyHeading('4. Save a roll')).toBe('4-save-a-roll');
    expect(slugifyHeading('Say this, not that')).toBe('say-this-not-that');
    expect(slugifyHeading('Versions: six different things')).toBe('versions-six-different-things');
  });

  it('flattens nested react-markdown children', () => {
    expect(plainHeadingText(['Pins and ', { props: { children: 'portable JSON' } }])).toBe(
      'Pins and portable JSON'
    );
  });

  it('extracts glossary h2s with stable ids', () => {
    const source = readFileSync(join(process.cwd(), 'docs/web/glossary.md'), 'utf8');
    const headings = extractMarkdownHeadings(source);
    expect(headings.map((h) => h.text)).toEqual([
      'The one-minute version',
      'Making art',
      'Keeping art',
      'Versions: six different things',
      'Ways in',
      'How names are spelled',
      'Say this, not that'
    ]);
    expect(headings.every((h) => h.depth === 2)).toBe(true);
    expect(headings.map((h) => h.id)).toEqual([
      'the-one-minute-version',
      'making-art',
      'keeping-art',
      'versions-six-different-things',
      'ways-in',
      'how-names-are-spelled',
      'say-this-not-that'
    ]);
  });

  it('skips headings inside fenced code and uniquifies duplicates', () => {
    const source = ['# Title', '', '```', '## Ignored', '```', '', '## Same', '', '## Same', ''].join('\n');
    expect(extractMarkdownHeadings(source)).toEqual([
      { depth: 2, text: 'Same', id: 'same' },
      { depth: 2, text: 'Same', id: 'same-1' }
    ]);
  });
});
