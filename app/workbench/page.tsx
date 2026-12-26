import { Metadata } from "next";
import WorkbenchClient from "./WorkbenchClient";

export const metadata: Metadata = {
  title: "Workbench",
  description: "Multi-tab workbench for splitting and running multiple tools simultaneously.",
  robots: {
    index: false,
    follow: true,
  },
  alternates: {
    canonical: "https://karuvilab.com/workbench/",
  },
};

export default function WorkbenchPage() {
  return <WorkbenchClient />;
}
