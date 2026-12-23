import { ToolEntry } from '../types';

export const luhnValidator: ToolEntry = {
  "id": "luhn-validator",
  "name": "Luhn Validator",
  "desc": "Verify credit card, IMEI, and account ID numbers using the Luhn Mod 10 checksum algorithm and compute check digits offline.",
  "href": "/developer-tools/luhn-validator/",
  "category": "developer",
  "subCategory": "Validators & Checkers",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "difficulty": "beginner",
  "status": "stable",
  "keywords": [
    "luhn validator",
    "mod 10 checksum",
    "imei check digit",
    "card validation",
    "developer"
  ],
  "input": null,
  "output": null,
  "related": ["uuid-generator", "nanoid-generator", "hash-generator"],
  "requiresNetwork": false
};
