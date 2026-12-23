import { ToolEntry } from '../types';

export const pdfAttachments: ToolEntry = {
  id: "pdf-attachments",
  name: "PDF Attachments",
  desc: "Inspect and extract hidden embedded files and attachments from any PDF locally in your browser, individually or bundled as a ZIP archive.",
  category: "pdf",
  subCategory: 'Security & Metadata',
  href: "/pdf-tools/pdf-attachments/",
  input: "pdf",
  output: "any-file",
  related: ["pdf-bookmarks", "pdf-preview", "pdf-editor"],
  status: "stable",
  keywords: ["pdf", "attachments", "extract", "embedded", "files"]
};
