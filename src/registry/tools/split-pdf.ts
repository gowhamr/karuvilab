import { ToolEntry } from '../types';

export const splitPdf: ToolEntry = {
  "id": "split-pdf",
  "name": "Split PDF",
  "desc": "Extract specific page ranges or split every PDF page into separate files packaged as PDF or ZIP locally inside your browser.",
  "href": "/pdf-tools/split-pdf/",
  "category": "pdf",
  "subCategory": "Organize & Edit",
  "input": "pdf",
  "output": "pdf",
  "status": "stable",
  "related": ["merge-pdf", "remove-pages", "reorder-pages", "compress-pdf"],
  "keywords": [
    "pdf",
    "split",
    "extract",
    "pages"
  ]
};
