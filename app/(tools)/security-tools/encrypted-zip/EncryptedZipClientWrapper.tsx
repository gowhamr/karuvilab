"use client";

import React, { Suspense } from "react";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const EncryptedZipClient = dynamic(() => import("./EncryptedZipClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function EncryptedZipClientWrapper() {
  return (
    <Suspense fallback={<ToolSkeleton />}>
      <EncryptedZipClient />
    </Suspense>
  );
}
