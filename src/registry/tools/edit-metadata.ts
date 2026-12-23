import { ToolEntry } from "../types";

export const editMetadata: ToolEntry = {
  id: "edit-metadata",
  name: "Edit PDF Metadata",
  desc: "View and edit PDF metadata fields including Title, Author, Subject, Keywords, Creator, and Producer locally in your browser with zero uploads.",
  category: "pdf",
  subCategory: "Security & Metadata",
  href: "/pdf-tools/edit-metadata/",
  icon: "FileEdit",
  keywords: ["pdf", "metadata", "properties", "author", "title", "keywords"],
  related: ["compress-pdf", "crop-pdf", "delete-blank-pages", "document-scanner"],
  schemaType: "WebApplication",
  status: "new",
};
