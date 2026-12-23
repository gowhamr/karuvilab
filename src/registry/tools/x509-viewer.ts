import { ToolEntry } from '../types';

export const x509Viewer: ToolEntry = {
  "id": "x509-viewer",
  "name": "X.509 Certificate Viewer",
  "desc": "Inspect PEM or Base64 X.509 SSL/TLS certificates, Subject, Issuer, validity dates, extensions, and SHA-256 fingerprints offline.",
  "href": "/security-tools/x509-viewer/",
  "category": "security",
  "subCategory": "Certificates & Keys",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "difficulty": "intermediate",
  "status": "stable",
  "keywords": [
    "x509 viewer",
    "ssl certificate inspector",
    "asn1 pem",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["pem-viewer", "public-key-inspector", "rsa-key-generator"],
  "requiresNetwork": false
};
