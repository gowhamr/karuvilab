import { ToolEntry } from '../types';

export const ecdhKeyExchange: ToolEntry = {
  "id": "ecdh-key-exchange",
  "name": "Ecdh Key Exchange",
  "desc": "Simulate Elliptic Curve Diffie-Hellman (ECDH) key exchange across P-256, P-384, and P-521 curves in your browser to derive shared secrets.",
  "href": "/security-tools/ecdh-key-exchange/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "new",
  "lastAdded": new Date().toISOString().split('T')[0],
  "keywords": [
    "ecdh key exchange",
    "security"
  ],
  "input": null,
  "output": null,
  "related": [],
  "subCategory": null,
  "requiresNetwork": false
};
