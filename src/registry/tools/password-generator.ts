import { ToolEntry } from '../types';

export const passwordGenerator: ToolEntry = {
  "id": "password-generator",
  "name": "Password Generator",
  "desc": "Generate cryptographically random passwords locally with Web Crypto, view entropy and crack-time stats, and check breaches via HIBP k-anonymity.",
  "href": "/security-tools/password-generator/",
  "category": "security",
  "keywords": [
    "password",
    "random",
    "strong",
    "generator"
  ],
    "difficulty": "beginner",
  "searchIntent": "transactional",
  "priority": 0.9,
  "icon": "",
  "related": [
    "hash-generator",
    "base64",
    "pbkdf2-generator"
  ],
  "status": "stable"
};
