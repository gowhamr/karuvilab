"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const AudioStudioClient = dynamic(() => import("./AudioStudioClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function AudioStudioClientWrapper() {
  return <AudioStudioClient />;
}
