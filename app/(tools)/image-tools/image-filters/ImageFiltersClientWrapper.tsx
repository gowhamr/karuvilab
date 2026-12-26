"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const ImageFiltersClient = dynamic(() => import("./ImageFiltersClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function ImageFiltersClientWrapper() {
  return <ImageFiltersClient />;
}
