import { describe, it, expect } from 'vitest';
import { DIAGRAM_TEMPLATES } from '../../features/markdown/components/DiagramTemplateGallery';

describe('Markdown Diagram Template Gallery', () => {
  it('contains comprehensive set of categorized templates', () => {
    expect(DIAGRAM_TEMPLATES.length).toBeGreaterThanOrEqual(12);

    const categories = new Set(DIAGRAM_TEMPLATES.map(t => t.category));
    expect(categories.has('Architecture')).toBe(true);
    expect(categories.has('Engineering')).toBe(true);
    expect(categories.has('Data & Planning')).toBe(true);
  });

  it('ensures all template snippets are valid fenced Mermaid blocks', () => {
    for (const tpl of DIAGRAM_TEMPLATES) {
      expect(tpl.id).toBeTruthy();
      expect(tpl.title).toBeTruthy();
      expect(tpl.description).toBeTruthy();
      expect(tpl.tags.length).toBeGreaterThan(0);

      const snippet = tpl.snippet.trim();
      expect(snippet.startsWith('```mermaid')).toBe(true);
      expect(snippet.endsWith('```')).toBe(true);
    }
  });

  it('verifies specialized engineering diagrams exist', () => {
    const ids = DIAGRAM_TEMPLATES.map(t => t.id);
    expect(ids).toContain('flowchart');
    expect(ids).toContain('sequence');
    expect(ids).toContain('er');
    expect(ids).toContain('gitgraph');
    expect(ids).toContain('mindmap');
    expect(ids).toContain('c4');
    expect(ids).toContain('kanban');
  });
});
