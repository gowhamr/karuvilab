import { ToolEntry } from "../types";

export const removeMetadata: ToolEntry = {
  id: "remove-metadata",
  name: "Remove PDF Metadata",
  desc: "Scrub hidden author, title, creation date, and embedded XMP metadata streams from PDF documents locally in your browser.",
  category: "pdf",
  subCategory: "Security & Metadata",
  href: "/pdf-tools/remove-metadata/",
  icon: "Eraser",
  input: "pdf",
  output: "pdf",
  status: "stable",
  related: ["edit-metadata", "lock-unlock-pdf", "compress-pdf", "watermark-pdf"],
  keywords: ["pdf", "metadata", "properties", "remove", "clear", "privacy", "xmp"]
};
