"use client";

import React, { Suspense } from "react";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const FileVaultClient = dynamic(() => import("./FileVaultClient"), {
  ssr: false,
  loading: () => <ToolSkeleton variant="dashboard" />,
});

export default function FileVaultClientWrapper() {
  return (
    <Suspense fallback={<ToolSkeleton variant="dashboard" />}>
      <FileVaultClient />
    </Suspense>
  );
}
