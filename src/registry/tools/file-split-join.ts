import { ToolEntry } from '../types';

export const fileSplitJoin: ToolEntry = {
  "id": "file-split-join",
  "name": "File Split & Join",
  "desc": "Split large files into SHA-256 verified binary chunks with a JSON manifest, or rejoin and verify split parts completely in your browser.",
  "href": "/file-tools/file-split-join/",
  "category": "utilities",
  "subCategory": "Files & Archives",
  "status": "new",
  "lastAdded": "2026-12-26",
  "keywords": [
    "file splitter",
    "split file",
    "join files",
    "file joiner",
    "binary split",
    "kvsplit",
    "sha-256 verify",
    "chunk file"
  ],
  "input": "any-file",
  "output": "any-file",
  "related": [
    "zip-creator",
    "zip-extractor",
    "hash-generator",
    "directory-manifest"
  ],
  "difficulty": "beginner",
  "searchIntent": "transactional",
  "priority": 0.8,
  "requiresNetwork": false,
  "schemaType": "WebApplication"
};
