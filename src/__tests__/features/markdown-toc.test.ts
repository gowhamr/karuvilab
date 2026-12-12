import { describe, it, expect } from 'vitest';
import { extractTableOfContents, generateMarkdownTocText } from '../../features/markdown/utils/toc-extractor';

describe('Markdown TOC Extractor', () => {
  it('extracts hierarchical headings correctly', () => {
    const md = `# Main Title
Some intro text

## Section 1: Introduction
Details here.

### Subsection 1.1: Architecture
More details.

## Section 2: Getting Started
Setup steps.
`;

    const headings = extractTableOfContents(md);
    expect(headings.length).toBe(4);

    expect(headings[0]?.text).toBe('Main Title');
    expect(headings[0]?.level).toBe(1);
    expect(headings[0]?.lineNumber).toBe(1);
    expect(headings[0]?.slug).toBe('main-title');

    expect(headings[1]?.text).toBe('Section 1: Introduction');
    expect(headings[1]?.level).toBe(2);
    expect(headings[1]?.lineNumber).toBe(4);

    expect(headings[2]?.text).toBe('Subsection 1.1: Architecture');
    expect(headings[2]?.level).toBe(3);
    expect(headings[2]?.lineNumber).toBe(7);

    expect(headings[3]?.text).toBe('Section 2: Getting Started');
    expect(headings[3]?.level).toBe(2);
    expect(headings[3]?.lineNumber).toBe(10);
  });

  it('ignores headings inside fenced code blocks', () => {
    const md = `# Document Title

\`\`\`markdown
# This is inside a code block
## Also in code block
\`\`\`

## Real Heading 2
`;

    const headings = extractTableOfContents(md);
    expect(headings.length).toBe(2);
    expect(headings[0]?.text).toBe('Document Title');
    expect(headings[1]?.text).toBe('Real Heading 2');
  });

  it('cleans markdown formatting from headings', () => {
    const md = `## **Bold Heading** and *Italic* and [Link Title](https://example.com) and \`code\``;
    const headings = extractTableOfContents(md);

    expect(headings.length).toBe(1);
    expect(headings[0]?.text).toBe('Bold Heading and Italic and Link Title and code');
    expect(headings[0]?.level).toBe(2);
  });

  it('generates valid markdown Table of Contents text', () => {
    const headings = [
      { id: '1', text: 'Overview', level: 1, lineNumber: 1, slug: 'overview' },
      { id: '2', text: 'Installation', level: 2, lineNumber: 5, slug: 'installation' },
      { id: '3', text: 'Configuration', level: 3, lineNumber: 10, slug: 'configuration' },
    ];

    const toc = generateMarkdownTocText(headings);
    expect(toc).toContain('## Table of Contents');
    expect(toc).toContain('- [Overview](#overview)');
    expect(toc).toContain('  - [Installation](#installation)');
    expect(toc).toContain('    - [Configuration](#configuration)');
  });

  it('handles empty markdown safely', () => {
    expect(extractTableOfContents('')).toEqual([]);
    expect(generateMarkdownTocText([])).toBe('');
  });
});
