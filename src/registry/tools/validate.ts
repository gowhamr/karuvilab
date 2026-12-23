import { ToolEntry } from '../types';

export const validate: ToolEntry = {
  "id": "validate",
  "name": "File Validator",
  "desc": "Inspect file metadata, verify magic byte signatures against extensions, check PDF page counts, image dimensions, and SHA-256 hashes locally.",
  "href": "/utilities/validate/",
  "category": "utilities",
  "status": "stable",
  "input": "any-file",
  "output": "text",
  "related": [
    "hash",
    "file-hash-generator",
    "pdf-info"
  ],
  "keywords": [
    "file validator",
    "magic bytes",
    "mime type checker",
    "sha256",
    "pdf pages"
  ],
  "requiresNetwork": false
};
