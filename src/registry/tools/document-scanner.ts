import { ToolEntry } from '../types';

export const documentScanner: ToolEntry = {
  "id": "document-scanner",
  "name": "Document & Book Scanner",
  "desc": "Scan multi-page documents and 2-page book spreads using live camera perspective crop, deskew, scan filters, and local PDF export.",
  "href": "/pdf-tools/document-scanner/",
  "category": "pdf",
  "subCategory": "Convert & Export",
  "input": "image",
  "output": "pdf",
  "related": ["compress-pdf", "crop-pdf", "ai-pdf-cleanup", "delete-blank-pages"],
  "schemaType": "WebApplication",
  "status": "new",
  "priority": 0.8,
  "keywords": [
    "document scanner",
    "book scanner",
    "camera to pdf",
    "scan to pdf",
    "perspective crop",
    "deskew"
  ]
};
