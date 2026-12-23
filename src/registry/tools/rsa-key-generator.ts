import { ToolEntry } from '../types';

export const rsaKeyGenerator: ToolEntry = {
  "id": "rsa-key-generator",
  "name": "RSA Key Generator",
  "desc": "Generate RSA public (SPKI) and private (PKCS#8) PEM key pairs from 1024 to 4096 bits locally in your browser via Web Crypto.",
  "href": "/security-tools/rsa-key-generator/",
  "category": "security",
  "subCategory": "Asymmetric Cryptography",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "difficulty": "intermediate",
  "status": "stable",
  "keywords": [
    "rsa key generator",
    "pem key pair",
    "spki pkcs8",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["rsa-encrypt-decrypt", "rsa-sign-verify", "pem-viewer"],
  "requiresNetwork": false
};
