import { ToolEntry } from '../types';

export const pemViewer: ToolEntry = {
  "id": "pem-viewer",
  "name": "PEM Viewer",
  "desc": "Inspect PEM-encoded certificates, public keys, and private keys with ASN.1 DER structure decoding and hex dumps locally in your browser.",
  "href": "/security-tools/pem-viewer/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "pem viewer",
    "asn1 decoder",
    "x509 certificate",
    "der hex dump",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["x509-viewer", "public-key-inspector", "private-key-checker"],
  "subCategory": null,
  "requiresNetwork": false
};
