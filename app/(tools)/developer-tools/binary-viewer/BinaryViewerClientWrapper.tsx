"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const BinaryViewerClient = dynamic(() => import("./BinaryViewerClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function BinaryViewerClientWrapper() {
  return <BinaryViewerClient />;
}
