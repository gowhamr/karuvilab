import { ToolEntry } from "../types";

export const cropPdf: ToolEntry = {
  id: "crop-pdf",
  name: "Crop PDF",
  desc: "Trim margins and set custom CropBox coordinates (x, y, width, height in points) across PDF pages locally in your browser with zero uploads.",
  category: "pdf",
  subCategory: "Optimize & Format",
  href: "/pdf-tools/crop-pdf/",
  icon: "Crop",
  keywords: ["pdf", "crop", "cropbox", "trim margins", "layout"],
  related: ["compress-pdf", "delete-blank-pages", "edit-metadata", "duplicate-pages"],
  schemaType: "WebApplication",
  status: "new",
};
