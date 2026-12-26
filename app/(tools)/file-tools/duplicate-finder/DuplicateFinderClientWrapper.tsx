"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const DuplicateFinderClient = dynamic(() => import("./DuplicateFinderClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function DuplicateFinderClientWrapper() {
  return <DuplicateFinderClient />;
}
