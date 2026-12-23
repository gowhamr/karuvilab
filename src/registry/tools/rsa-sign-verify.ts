import { ToolEntry } from '../types';

export const rsaSignVerify: ToolEntry = {
  "id": "rsa-sign-verify",
  "name": "RSA Sign & Verify",
  "desc": "Sign messages with a PKCS#8 private key or verify Base64 RSA signatures with an SPKI public key using SHA-256 or SHA-512.",
  "href": "/security-tools/rsa-sign-verify/",
  "category": "security",
  "subCategory": "Asymmetric Cryptography",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "difficulty": "intermediate",
  "status": "stable",
  "keywords": [
    "rsa sign",
    "rsa verify",
    "digital signature",
    "pkcs8 spki",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["rsa-key-generator", "rsa-encrypt-decrypt", "pem-viewer"],
  "requiresNetwork": false
};
