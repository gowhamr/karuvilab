import { ToolEntry } from '../types';

export const rsaEncryptDecrypt: ToolEntry = {
  "id": "rsa-encrypt-decrypt",
  "name": "RSA Encrypt & Decrypt",
  "desc": "Encrypt plaintext with an SPKI RSA public key or decrypt Base64 ciphertext with a PKCS#8 private key locally via Web Crypto OAEP.",
  "href": "/security-tools/rsa-encrypt-decrypt/",
  "category": "security",
  "subCategory": "Asymmetric Cryptography",
  "icon": null,
  "color": null,
  "featured": false,
  "popular": false,
  "difficulty": "intermediate",
  "status": "stable",
  "keywords": [
    "rsa encrypt",
    "rsa decrypt",
    "rsa oaep",
    "public key encryption",
    "security"
  ],
  "input": null,
  "output": null,
  "related": ["rsa-key-generator", "rsa-sign-verify", "aes-encrypt-decrypt"],
  "requiresNetwork": false
};
