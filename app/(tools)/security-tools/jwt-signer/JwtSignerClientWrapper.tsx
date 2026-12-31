"use client";
import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const JwtSignerClient = dynamic(() => import("./JwtSignerClient"), {
  ssr: false,
  loading: () => <ToolSkeleton />,
});

export default function JwtSignerClientWrapper() {
  return <JwtSignerClient />;
}
