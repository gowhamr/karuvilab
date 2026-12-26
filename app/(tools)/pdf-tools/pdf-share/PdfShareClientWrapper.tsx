"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const PdfShareClient = dynamic(() => import("./PdfShareClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function PdfShareClientWrapper() {
  return (
    <Suspense fallback={<ToolSkeleton />}>
      <PdfShareClient />
    </Suspense>
  );
}
