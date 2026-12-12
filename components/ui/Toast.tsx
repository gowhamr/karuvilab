"use client";

import React, { createContext, useContext, useCallback, useEffect, useState, ReactNode } from "react";
import { toast as sonnerToast, Toaster } from "sonner";

export type ToastType = "success" | "error" | "info" | "warn";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastContextType {
  toast: (message: string, type?: ToastType, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within a ToastProvider");
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const syncTheme = () => {
      const attr = document.documentElement.getAttribute("data-theme");
      setResolvedTheme(attr === "light" ? "light" : "dark");
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const toast = useCallback((message: string, type: ToastType = "success", action?: ToastAction) => {
    const options = action ? {
      action: {
        label: action.label,
        onClick: action.onClick
      }
    } : undefined;

    switch (type) {
      case "success":
        sonnerToast.success(message, options);
        break;
      case "error":
        sonnerToast.error(message, options);
        break;
      case "info":
        sonnerToast.info(message, options);
        break;
      case "warn":
        sonnerToast.warning(message, options);
        break;
      default:
        sonnerToast(message, options);
    }
  }, []);

  const contextValue = React.useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={contextValue}>
      <Toaster
        closeButton
        richColors
        position="bottom-right"
        theme={resolvedTheme}
        toastOptions={{
          classNames: {
            toast: "rounded-card font-sans",
          },
        }}
      />
      {children}
    </ToastContext.Provider>
  );
}
