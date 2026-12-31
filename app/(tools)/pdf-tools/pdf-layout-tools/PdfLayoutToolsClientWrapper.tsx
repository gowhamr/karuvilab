"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const PdfLayoutToolsClient = dynamic(() => import("./PdfLayoutToolsClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function PdfLayoutToolsClientWrapper() {
  return (
    <Suspense fallback={<ToolSkeleton />}>
      <PdfLayoutToolsClient />
    </Suspense>
  );
}
