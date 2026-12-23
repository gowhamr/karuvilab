import { ToolEntry } from '../types';

export const wordToPdf: ToolEntry = {
  "id": "word-to-pdf",
  "name": "Word to PDF",
  "desc": "Convert text-based Microsoft Word (.docx) files into clean, printable A4 PDF documents privately inside your browser offline.",
  "href": "/pdf-tools/word-to-pdf/",
  "category": "pdf",
  "subCategory": "Convert & Export",
  "featured": false,
  "popular": false,
  "status": "stable",
  "keywords": [
    "word to pdf",
    "docx to pdf",
    "pdf"
  ],
  "input": "text",
  "output": "pdf",
  "related": ["pdf-to-word", "merge-pdf", "compress-pdf", "watermark-pdf"],
  "requiresNetwork": false
};
