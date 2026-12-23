import { ToolEntry } from '../types';

export const ibanValidator: ToolEntry = {
  "id": "iban-validator",
  "name": "Iban Validator",
  "desc": "Validate IBAN numbers with ISO 13616 Mod-97 checksums and country lengths, inspect BBAN parts, and verify SWIFT/BIC codes locally.",
  "href": "/security-tools/iban-validator/",
  "category": "security",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "status": "new",
  "lastAdded": new Date().toISOString().split('T')[0],
  "keywords": [
    "iban validator",
    "security"
  ],
  "input": null,
  "output": null,
  "related": [],
  "subCategory": null,
  "requiresNetwork": false
};
