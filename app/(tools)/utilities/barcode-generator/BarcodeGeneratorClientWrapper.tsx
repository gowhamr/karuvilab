"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const BarcodeGeneratorClient = dynamic(() => import("./BarcodeGeneratorClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function BarcodeGeneratorClientWrapper() {
  return <BarcodeGeneratorClient />;
}
