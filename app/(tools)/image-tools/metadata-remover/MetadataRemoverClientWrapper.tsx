"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const MetadataRemoverClient = dynamic(() => import("./MetadataRemoverClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function MetadataRemoverClientWrapper() {
  return <MetadataRemoverClient />;
}
