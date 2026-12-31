"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const ScreenMediaStudioClient = dynamic(
  () => import("./ScreenMediaStudioClient"),
  {
    ssr: false,
    loading: () => <ToolSkeleton />,
  }
);

export default function ScreenMediaStudioClientWrapper() {
  return <ScreenMediaStudioClient />;
}
