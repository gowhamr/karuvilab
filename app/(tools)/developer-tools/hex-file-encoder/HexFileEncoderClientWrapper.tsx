"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const HexFileEncoderClient = dynamic(() => import("./HexFileEncoderClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function HexFileEncoderClientWrapper() {
  return <HexFileEncoderClient />;
}
