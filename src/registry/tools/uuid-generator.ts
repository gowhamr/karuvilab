import { ToolEntry } from '../types';

export const uuidGenerator: ToolEntry = {
  "id": "uuid-generator",
  "name": "UUID Generator",
  "desc": "Generate and validate UUIDs (v1, v4, v5, v7) locally using Web Crypto with bulk generation and standard, uppercase, brace, or URN formatting.",
  "href": "/developer-tools/uuid-generator/",
  "category": "developer",
  "subCategory": "Generators",
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "uuid generator",
    "guid",
    "uuid v7",
    "developer"
  ],
  "input": "text",
  "output": "text",
  "related": ["nanoid-generator", "hash-generator", "hmac-generator", "password-generator"],
  "requiresNetwork": false
};
