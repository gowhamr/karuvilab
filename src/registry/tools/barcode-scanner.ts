import { ToolEntry } from '../types';

export const barcodeScanner: ToolEntry = {
  "id": "barcode-scanner",
  "name": "Barcode & QR Scanner",
  "desc": "Scan QR codes, UPC, EAN, Code 128, and Data Matrix barcodes locally using your camera or uploaded images with zero uploads.",
  "href": "/utilities/barcode-scanner/",
  "category": "utilities",
  "keywords": [
    "barcode",
    "qr scanner",
    "upc",
    "ean",
    "scan"
  ],
  "difficulty": "beginner",
  "searchIntent": "transactional",
  "priority": 0.8,
  "status": "stable",
  "lastAdded": "2026-06-05",
  "schemaType": "WebApplication",
  "input": "image",
  "output": "text",
  "related": [
    "qrcode",
    "wifi-qr-code",
    "image-metadata"
  ]
};
