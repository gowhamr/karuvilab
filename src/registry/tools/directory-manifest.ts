import { ToolEntry } from '../types';

export const directoryManifest: ToolEntry = {
  "id": "directory-manifest",
  "name": "Directory Manifest",
  "desc": "Hash every file in a local folder using MD5, SHA-256, or SHA-512 in a Web Worker and export JSON, CSV, or sha256sum manifests.",
  "href": "/security-tools/directory-manifest/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "new",
  "lastAdded": new Date().toISOString().split('T')[0],
  "keywords": [
    "directory manifest",
    "security"
  ],
  "input": null,
  "output": null,
  "related": [],
  "subCategory": null,
  "requiresNetwork": false
};
