import { ToolEntry } from '../types';

export const qrcode: ToolEntry = {
  "id": "qrcode",
  "name": "QR Code Generator",
  "desc": "Generate customizable QR codes for URLs, plain text, UPI payments, Wi-Fi networks, and vCards offline in your browser with PNG download.",
  "href": "/utilities/qrcode/",
  "category": "utilities",
  "status": "stable",
  "keywords": [
    "qr",
    "qrcode",
    "qr code generator",
    "upi qr",
    "wifi qr",
    "vcard qr"
  ],
  "input": "text",
  "output": "image",
  "related": [
    "barcode-scanner",
    "wifi-qr-code",
    "url-cleaner"
  ],
  "requiresNetwork": false
};
