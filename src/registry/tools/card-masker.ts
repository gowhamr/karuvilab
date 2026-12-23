import { ToolEntry } from '../types';

export const cardMasker: ToolEntry = {
  "id": "card-masker",
  "name": "Card Masker",
  "desc": "Detect Luhn-valid payment card numbers in text or logs and mask middle digits locally using configurable PCI-DSS first/last digit rules.",
  "href": "/security-tools/card-masker/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "new",
  "lastAdded": new Date().toISOString().split('T')[0],
  "keywords": [
    "card masker",
    "security"
  ],
  "input": null,
  "output": null,
  "related": [],
  "subCategory": null,
  "requiresNetwork": false
};
