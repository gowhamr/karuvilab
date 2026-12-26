import type { Metadata } from "next";
import { TOOL_COUNT } from "@/src/tool-registry";
import AllToolsClientWrapper from "./AllToolsClientWrapper";

export const metadata: Metadata = {
  title: "All browser tools",
  description: `${TOOL_COUNT} utilities for files, PDFs, images, code, and math. Core tools run locally in your browser without an account; network tools state when they connect.`,
  keywords: ["browser tools", "online utilities", "calculators", "image editor", "pdf editor", "developer tools"],
  alternates: {
    canonical: "https://karuvilab.com/all-tools/",
  },
};

export default function AllToolsPage() {
  return <AllToolsClientWrapper />;
}
