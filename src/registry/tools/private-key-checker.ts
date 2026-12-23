import { ToolEntry } from '../types';

export const privateKeyChecker: ToolEntry = {
  "id": "private-key-checker",
  "name": "Private Key Checker",
  "desc": "Inspect PKCS#8 and PKCS#1 private key structures, detect key algorithms, and compute SHA-256 fingerprints locally in your browser.",
  "href": "/security-tools/private-key-checker/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "private key checker",
    "pkcs8",
    "pkcs1",
    "pem validator",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["public-key-inspector", "pem-viewer", "rsa-key-generator"],
  "subCategory": null,
  "requiresNetwork": false
};
