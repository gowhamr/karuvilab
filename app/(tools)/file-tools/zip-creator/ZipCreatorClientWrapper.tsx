"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const ZipCreatorClient = dynamic(() => import("./ZipCreatorClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function ZipCreatorClientWrapper() {
  return <ZipCreatorClient />;
}
