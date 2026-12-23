import { ToolEntry } from '../types';

export const pbkdf2Generator: ToolEntry = {
  "id": "pbkdf2-generator",
  "name": "PBKDF2 Generator",
  "desc": "Derive cryptographic keys from passwords using PBKDF2 with SHA-1, SHA-256, SHA-384, or SHA-512 in a local Web Worker with hex and Base64 output.",
  "href": "/security-tools/pbkdf2-generator/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "pbkdf2 generator",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["hash-generator", "hmac-generator", "hkdf-generator"],
  "subCategory": null,
  "requiresNetwork": false
};
