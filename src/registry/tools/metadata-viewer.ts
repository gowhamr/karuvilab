import { ToolEntry } from '../types';

export const metadataViewer: ToolEntry = {
  id: "metadata-viewer",
  name: "Metadata Viewer",
  desc: "Inspect file forensics, magic byte signatures, EXIF data, embedded metadata, and privacy risks locally in your browser with zero uploads.",
  href: "/security-tools/metadata-viewer/",
  category: "security",
  keywords: ["metadata", "exif", "forensics", "privacy", "file"],
  related: ["hash-generator", "remove-metadata", "pem-viewer"],
  priority: 0.8,
  status: "stable"
};
