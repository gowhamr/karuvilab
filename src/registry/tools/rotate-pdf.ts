import { ToolEntry } from '../types';

export const rotatePdf: ToolEntry = {
  "id": "rotate-pdf",
  "name": "Rotate PDF",
  "desc": "Rotate all PDF pages or adjust individual page orientations by 90, 180, or 270 degrees losslessly right inside your browser.",
  "href": "/pdf-tools/rotate-pdf/",
  "category": "pdf",
  "subCategory": "Organize & Edit",
  "input": "pdf",
  "output": "pdf",
  "status": "stable",
  "related": ["rotate-selected-pages", "reorder-pages", "merge-pdf", "split-pdf"],
  "keywords": [
    "pdf",
    "rotate",
    "flip",
    "orientation"
  ]
};
