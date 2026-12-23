"use client";

import dynamic from "next/dynamic";
import { ToolSkeleton } from "@/components/ui/ToolSkeleton";

const DataCalculatorClient = dynamic(
  () => import('@/components/tools/data-calculator/DataCalculatorClient'),
  { ssr: false, loading: () => <ToolSkeleton /> }
);

export default function DataCalculatorWrapper() {
  return <DataCalculatorClient />;
}
