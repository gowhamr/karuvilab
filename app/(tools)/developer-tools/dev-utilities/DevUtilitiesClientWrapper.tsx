"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const DevUtilitiesClient = dynamic(() => import("./DevUtilitiesClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function DevUtilitiesClientWrapper() {
  return <DevUtilitiesClient />;
}
