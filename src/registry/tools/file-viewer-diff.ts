import { ToolEntry } from '../types';

export const fileViewerDiff: ToolEntry = {
  "id": "file-viewer-diff",
  "name": "File Viewer & Diff",
  "desc": "View, edit, and beautify code or text files with syntax highlighting and compare file differences side by side locally with no uploads.",
  "href": "/file-tools/file-viewer-diff/",
  "category": "utilities",
  "subCategory": "Files & Archives",
  "input": [
    "any-file",
    "text"
  ],
  "output": [
    "any-file",
    "text"
  ],
  "keywords": [
    "file viewer",
    "diff",
    "compare",
    "editor",
    "source code"
  ],
  "featured": true,
    "difficulty": "intermediate",
  "status": "new",
  "schemaType": "SoftwareApplication"
};
