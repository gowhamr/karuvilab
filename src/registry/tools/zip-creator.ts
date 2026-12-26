import { ToolEntry } from '../types';

export const zipCreator: ToolEntry = {
  "id": "zip-creator",
  "name": "ZIP Creator",
  "desc": "Create ZIP archives from multiple files or folders locally in your browser with relative paths, compression levels, and size metrics.",
  "href": "/file-tools/zip-creator/",
  "category": "utilities",
  "subCategory": "Files & Archives",
  "status": "new",
  "lastAdded": "2026-12-25",
  "keywords": [
    "zip creator",
    "create zip",
    "archive",
    "folder to zip",
    "compress files",
    "fflate"
  ],
  "input": "any-file",
  "output": "any-file",
  "related": [
    "zip-extractor",
    "directory-manifest",
    "hash-generator",
    "validate"
  ],
  "difficulty": "beginner",
  "searchIntent": "transactional",
  "priority": 0.8,
  "requiresNetwork": false,
  "schemaType": "WebApplication"
};
