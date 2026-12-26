"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const CsvStudioClient = dynamic(() => import("./CsvStudioClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function CsvStudioClientWrapper() {
  return <CsvStudioClient />;
}
