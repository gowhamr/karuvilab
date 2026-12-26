"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const ZipExtractorClient = dynamic(() => import("./ZipExtractorClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function ZipExtractorClientWrapper() {
  return <ZipExtractorClient />;
}
