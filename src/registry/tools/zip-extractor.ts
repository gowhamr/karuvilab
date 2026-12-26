import { ToolEntry } from '../types';

export const zipExtractor: ToolEntry = {
  "id": "zip-extractor",
  "name": "ZIP Extractor",
  "desc": "Inspect and extract ZIP archives locally in your browser with selective extraction, zip-slip traversal blocking, and zip-bomb protection.",
  "href": "/file-tools/zip-extractor/",
  "category": "utilities",
  "subCategory": "Files & Archives",
  "status": "new",
  "lastAdded": "2026-12-25",
  "keywords": [
    "zip extractor",
    "unzip online",
    "extract zip",
    "zip viewer",
    "zip slip",
    "fflate"
  ],
  "input": "any-file",
  "output": "any-file",
  "related": [
    "zip-creator",
    "validate",
    "hash-generator",
    "metadata-viewer"
  ],
  "difficulty": "beginner",
  "searchIntent": "transactional",
  "priority": 0.8,
  "requiresNetwork": false,
  "schemaType": "WebApplication"
};
