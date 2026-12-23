"use client";

import React, { useState } from "react";
import { m, AnimatePresence } from "framer-motion";
import RegexTesterClient from "@/src/features/regex/components/RegexTesterClient";
import JSONFormatterClient from "@/src/features/json-formatter/components/JSONFormatterClient";
import DiffCheckerClient from "@/src/features/diff-checker/components/DiffCheckerClient";
import { ApiTester } from "./ApiTester";
import { Regex, Code2, Braces, Network } from "lucide-react";

type TabId = "api" | "regex" | "json" | "diff";

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: "api", label: "API Tester", icon: Network },
  { id: "regex", label: "Regex Tester", icon: Regex },
  { id: "json", label: "JSON Formatter", icon: Braces },
  { id: "diff", label: "Text Diff", icon: Code2 },
];

export default function QAWorkbenchClient() {
  const [activeTab, setActiveTab] = useState<TabId>("api");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 p-2 bg-surface border border-border rounded-2xl" role="tablist" aria-label="QA Workbench tools">
        {TABS.map(tab => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[120px] min-h-11 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                isActive
                  ? "bg-primary text-white shadow-sm"
                  : "bg-transparent text-text-muted hover:text-text hover:bg-bg"
              }`}
            >
              <Icon size={16} aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="min-h-[500px]">
        <AnimatePresence mode="wait">
          <m.div
            key={activeTab}
            role="tabpanel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === "api" && <ApiTester />}
            {activeTab === "regex" && <RegexTesterClient />}
            {activeTab === "json" && <JSONFormatterClient />}
            {activeTab === "diff" && <DiffCheckerClient />}
          </m.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
