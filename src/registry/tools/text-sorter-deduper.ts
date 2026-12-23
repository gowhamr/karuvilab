import { ToolEntry } from '../types';

export const textSorterDeduper: ToolEntry = {
  "id": "text-sorter-deduper",
  "name": "Text Sorter & Deduplicator",
  "desc": "Sort lines alphabetically or by length, remove duplicate entries, trim whitespace, reverse order, and shuffle lists privately in your browser.",
  "href": "/productivity/text-sorter-deduper/",
  "category": "productivity",
  "subCategory": "Writing & Text",
  "keywords": [
    "sort",
    "deduplicate",
    "text",
    "lines",
    "alphabetical"
  ],
  "difficulty": "beginner",
  "searchIntent": "transactional",
  "priority": 0.7,
  "status": "stable",
  "input": "text",
  "output": "text",
  "related": ["text-case-converter", "word-counter", "diff-checker", "slug-generator"],
  "schemaType": "WebApplication"
};
