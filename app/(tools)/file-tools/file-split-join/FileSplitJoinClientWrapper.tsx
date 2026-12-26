"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const FileSplitJoinClient = dynamic(() => import("./FileSplitJoinClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function FileSplitJoinClientWrapper() {
  return <FileSplitJoinClient />;
}
