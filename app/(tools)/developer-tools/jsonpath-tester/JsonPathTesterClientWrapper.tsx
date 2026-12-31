"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const JsonPathTesterClient = dynamic(() => import("./JsonPathTesterClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function JsonPathTesterClientWrapper() {
  return <JsonPathTesterClient />;
}
