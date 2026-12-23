import { ToolEntry } from "../types";

export const pageSizeConverter: ToolEntry = {
  id: "page-size-converter",
  name: "Page Size Converter",
  desc: "Convert PDF pages to standard A4, Letter, or Legal dimensions locally in your browser with scale-to-fit and page orientation controls.",
  category: "pdf",
  subCategory: 'Convert & Export',
  href: "/pdf-tools/page-size-converter/",
  icon: "Maximize",
  keywords: ["pdf", "resize", "scale", "layout"],
  related: ["crop-pdf", "rotate-pdf", "organize-pdf"],
  status: "stable"
};
