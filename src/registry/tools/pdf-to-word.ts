import { ToolEntry } from '../types';

export const pdfToWord: ToolEntry = {
  "id": "pdf-to-word",
  "name": "PDF to Word",
  "desc": "Extract text from PDF documents and export editable Word (.docx) files completely in your browser with zero server uploads.",
  "href": "/pdf-tools/pdf-to-word/",
  "category": "pdf",
  "subCategory": "Convert & Export",
  "input": "pdf",
  "output": "text",
  "status": "stable",
  "related": [
    "word-to-pdf",
    "pdf-to-image",
    "edit-metadata"
  ],
  "keywords": [
    "pdf",
    "word",
    "docx",
    "convert"
  ]
};
