"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const DocumentScannerClient = dynamic(
  () => import("./DocumentScannerClient"),
  { ssr: false, loading: () => <ToolSkeleton /> }
);

export default function DocumentScannerClientWrapper() {
  return <DocumentScannerClient />;
}
