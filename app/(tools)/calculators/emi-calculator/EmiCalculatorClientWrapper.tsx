"use client";

import { useCallback } from "react";
import dynamic from "next/dynamic";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { useSessionStore } from "@/src/store/useSessionStore";
import { useEmiStore } from "@/src/features/emi-calculator/store";

const EMICalculatorClient = dynamic(() => import("@/components/tools/emi/EMICalculatorClient"), {
  ssr: false,
  loading: () => <div className="min-h-full animate-pulse bg-surface rounded-6xl" />,
});

export default function EmiCalculatorClientWrapper() {
  const handleRetry = useCallback(() => {
    useSessionStore.getState().clearState("emi-calculator");
    useEmiStore.getState().resetInputs();
  }, []);

  return (
    <ErrorBoundary onRetry={handleRetry}>
      <EMICalculatorClient />
    </ErrorBoundary>
  );
}
