import { ToolEntry } from '../types';

export const lockUnlockPdf: ToolEntry = {
  "id": "lock-unlock-pdf",
  "name": "Lock / Unlock PDF",
  "desc": "Review PDF password protection settings locally; note that pdf-lib currently lacks native encryption and password decryption support.",
  "href": "/pdf-tools/lock-unlock/",
  "category": "pdf",
  "subCategory": "Security & Metadata",
  "input": "pdf",
  "output": "pdf",
  "keywords": [
    "pdf",
    "password",
    "lock",
    "unlock",
    "encrypt"
  ]
};
