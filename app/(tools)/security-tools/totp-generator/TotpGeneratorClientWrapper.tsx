"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const TotpGeneratorClient = dynamic(() => import("./TotpGeneratorClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function TotpGeneratorClientWrapper() {
  return <TotpGeneratorClient />;
}
