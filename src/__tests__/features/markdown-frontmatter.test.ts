import { describe, it, expect } from 'vitest';
import { parseFrontmatter } from '../../features/markdown/utils/frontmatter-parser';

describe('Markdown Frontmatter Parser', () => {
  it('parses valid YAML frontmatter attributes correctly', () => {
    const md = `---
title: "Modern Web Engineering"
date: 2026-09-03
author: Gowham
draft: false
tags: [nextjs, react, markdown]
---

# Main Content Here
This is the article body.
`;

    const result = parseFrontmatter(md);
    expect(result.hasFrontmatter).toBe(true);
    expect(result.type).toBe('yaml');
    expect(result.attributes.title).toBe('Modern Web Engineering');
    expect(result.attributes.date).toBe('2026-09-03');
    expect(result.attributes.author).toBe('Gowham');
    expect(result.attributes.draft).toBe(false);
    expect(result.attributes.tags).toEqual(['nextjs', 'react', 'markdown']);
    expect(result.body).toContain('# Main Content Here');
  });

  it('parses multiline list items in YAML frontmatter', () => {
    const md = `---
title: Multiline Tags
tags:
  - engineering
  - privacy
  - speed
---
Document body
`;

    const result = parseFrontmatter(md);
    expect(result.hasFrontmatter).toBe(true);
    expect(result.attributes.tags).toEqual(['engineering', 'privacy', 'speed']);
    expect(result.attributes.title).toBe('Multiline Tags');
  });

  it('parses TOML frontmatter (+++ ... +++)', () => {
    const md = `+++
title = "Hugo Post"
draft = true
+++
Hello World
`;

    const result = parseFrontmatter(md);
    expect(result.hasFrontmatter).toBe(true);
    expect(result.type).toBe('toml');
    expect(result.attributes.title).toBe('Hugo Post');
    expect(result.attributes.draft).toBe(true);
    expect(result.body).toContain('Hello World');
  });

  it('returns hasFrontmatter: false when no frontmatter is present', () => {
    const md = `# Just Normal Markdown
No frontmatter at the top.
`;

    const result = parseFrontmatter(md);
    expect(result.hasFrontmatter).toBe(false);
    expect(result.type).toBeNull();
    expect(result.attributes).toEqual({});
    expect(result.body).toBe(md);
  });
});
