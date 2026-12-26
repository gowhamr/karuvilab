"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const AirGapTransferClient = dynamic(() => import("./AirGapTransferClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function AirGapTransferClientWrapper() {
  return <AirGapTransferClient />;
}
