import { ToolEntry } from '../types';

export const compressPdf: ToolEntry = {
  "id": "compress-pdf",
  "name": "Compress PDF",
  "desc": "Reduce PDF file size locally in your browser with zero uploads, optimizing documents for email, portals, and offline workflows.",
  "href": "/pdf-tools/compress-pdf/",
  "category": "pdf",
  "subCategory": "Optimize & Format",
  "input": "pdf",
  "output": "pdf",
  "keywords": [
    "pdf",
    "compress",
    "reduce",
    "size"
  ],
  "popular": true,
  "priority": 0.8,
  "related": ["merge-pdf", "split-pdf", "lock-unlock-pdf", "watermark-pdf"]
};
