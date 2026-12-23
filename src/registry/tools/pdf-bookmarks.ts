import { ToolEntry } from '../types';

export const pdfBookmarks: ToolEntry = {
  id: "pdf-bookmarks",
  name: "PDF Bookmarks",
  desc: "View your PDF document outline and bookmark hierarchy locally in your browser, then export the table of contents as JSON or plain text.",
  category: "pdf",
  subCategory: 'Security & Metadata',
  href: "/pdf-tools/pdf-bookmarks/",
  input: "pdf",
  output: "json",
  related: ["pdf-attachments", "pdf-preview", "pdf-editor"],
  status: "stable",
  keywords: ["pdf", "bookmarks", "outline", "toc", "table of contents"]
};
