import { ToolEntry } from '../types';

export const publicKeyInspector: ToolEntry = {
  "id": "public-key-inspector",
  "name": "Public Key Inspector",
  "desc": "Inspect X.509 SPKI public keys locally to extract algorithm OIDs, DER bit lengths, and SHA-256 fingerprints with zero server uploads.",
  "href": "/security-tools/public-key-inspector/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "public key inspector",
    "spki pem",
    "sha256 fingerprint",
    "asn1",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["private-key-checker", "pem-viewer", "x509-viewer"],
  "subCategory": null,
  "requiresNetwork": false
};
