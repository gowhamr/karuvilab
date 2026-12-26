import { ToolEntry } from '../types';

export const wifiQrCode: ToolEntry = {
  "id": "wifi-qr-code",
  "name": "WiFi QR Code Generator",
  "desc": "Generate scannable WiFi QR codes locally in your browser for WPA, WEP, or open networks, including hidden SSIDs, with instant PNG download.",
  "href": "/productivity/wifi-qr-code/",
  "category": "productivity",
  "subCategory": "Utilities",
  "keywords": [
    "wifi",
    "qr code",
    "generator",
    "wpa",
    "wep",
    "network"
  ],
  "difficulty": "beginner",
  "searchIntent": "transactional",
  "priority": 0.8,
  "status": "stable",
  "input": "text",
  "output": "image",
  "related": [
    "qrcode",
    "password-generator",
    "barcode-scanner",
    "url-encoder"
  ],
  "schemaType": "WebApplication"
};
