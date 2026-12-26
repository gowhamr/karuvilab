"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { 
  MoreVertical, Flag, Lightbulb, Shield, 
  RotateCcw, ChevronRight, Share2, HelpCircle, MessageSquare
} from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { useSupportStore } from "@/src/store/useSupportStore";
import { useToast } from "@/components/ui/Toast";
import { copyToClipboard } from "@/src/lib/clipboard";
import { useFullscreenContext } from "@/src/contexts/FullscreenContext";
import { Maximize2 } from "lucide-react";
import { ALL_TOOLS } from "@/src/tool-registry";

const NETWORK_TOOL_IDS = new Set(["currency-converter", "internet-speed-test", "password-generator", "html-viewer", "qa-workbench"]);

interface ToolMoreMenuProps {
  toolId: string;
  toolName: string;
}

export function ToolMoreMenu({ toolId, toolName }: ToolMoreMenuProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{x: "left" | "right", y: "top" | "bottom"}>({ x: "right", y: "bottom" });
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = `menu-${toolId}`;
  const openFeedback = useSupportStore(state => state.openFeedback);
  const { toast } = useToast();
  const { enterFocus } = useFullscreenContext();

  useEffect(() => {
    if (isOpen && menuRef.current) {
      const handle = requestAnimationFrame(() => {
        if (!menuRef.current) return;
        const rect = menuRef.current.getBoundingClientRect();
        const isNearLeft = rect.left < 250;
        const isNearBottom = rect.bottom > window.innerHeight - 350;

        setPosition({
          x: isNearLeft ? "left" : "right",
          y: isNearBottom ? "top" : "bottom"
        });
      });
      return () => cancelAnimationFrame(handle);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard support: Escape + ArrowDown/ArrowUp roving focus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape") {
        setIsOpen(false);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
        if (items.length === 0) return;
        e.preventDefault();
        const activeIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        const nextIdx = e.key === "ArrowDown"
          ? (activeIdx + 1) % items.length
          : (activeIdx <= 0 ? items.length - 1 : activeIdx - 1);
        items[nextIdx]?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `KV - ${toolName}`,
          url: window.location.href,
        });
      } else {
        throw new Error("Share not supported");
      }
    } catch {
      const ok = await copyToClipboard(window.location.href);
      if (ok) {
        toast("Link copied to clipboard", "success");
      } else {
        toast("Copy link from your browser address bar", "error");
      }
    }
    setIsOpen(false);
  };

  const menuItems = [
    {
      label: "Share Tool",
      icon: Share2,
      onClick: handleShare
    },
    {
      label: "Help & Docs",
      icon: HelpCircle,
      onClick: () => { router.push("/help/"); }
    },
    {
      label: "Fullscreen Mode",
      icon: Maximize2,
      onClick: () => {
        enterFocus(toolId);
        setIsOpen(false);
      }
    },
    { 
      label: "Report Issue", 
      icon: Flag, 
      onClick: () => openFeedback("bug", { toolId, toolName }) 
    },
    { 
      label: "Suggest Feature", 
      icon: Lightbulb, 
      onClick: () => openFeedback("feature", { toolId, toolName }) 
    },
    { 
      label: "Give Feedback", 
      icon: MessageSquare, 
      onClick: () => openFeedback("other", { toolId, toolName }) 
    },
    { 
      label: "Privacy Info", 
      icon: Shield, 
      onClick: () => {
        const entry = ALL_TOOLS.find(t => t.id === toolId);
        const usesNetwork = Boolean(entry?.requiresNetwork) || NETWORK_TOOL_IDS.has(toolId);
        toast(
          usesNetwork
            ? "Core UI runs locally; this tool can make targeted network requests disclosed in our Privacy Policy."
            : "Processing runs locally in your browser. Optional feedback forms transmit only what you submit.",
          "info"
        );
      }
    },
    { 
      label: "Reset Tool", 
      icon: RotateCcw, 
      onClick: () => {
        window.location.reload();
      },
      danger: true,
      divider: true
    },
  ];

  const xClass = position.x === "right" ? "right-0" : "left-0";
  const yClass = position.y === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5";
  const originClass = position.y === "top" 
    ? (position.x === "right" ? "origin-bottom-right" : "origin-bottom-left")
    : (position.x === "right" ? "origin-top-right" : "origin-top-left");

  return (
    <div className="relative flex items-center gap-2" ref={menuRef}>
      <button 
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`min-w-11 min-h-11 w-11 h-11 p-2 border rounded-btn transition-colors active:scale-[0.985] outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg flex items-center justify-center z-above relative cursor-pointer ${
          isOpen
            ? "bg-primary border-primary text-white"
            : "bg-surface border-border text-text-2 hov:text-text hov:border-border-strong hov:bg-surface-elevated"
        }`}
        aria-label="More options"
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-controls={menuId}
      >
        <MoreVertical className="w-5 h-5" aria-hidden="true" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <m.div
            id={menuId}
            role="menu"
            initial={{ opacity: 0, scale: 0.96, y: position.y === "top" ? 6 : -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: position.y === "top" ? 6 : -6 }}
            transition={{ duration: 0.15 }}
            className={`absolute ${xClass} ${yClass} w-56 max-w-[calc(100vw-2rem)] bg-surface border border-border shadow-lg rounded-card p-2 z-dropdown overflow-hidden ${originClass}`}
          >
            <div className="px-3 py-2 text-[13px] font-medium text-text-muted border-b border-border mb-1.5">
              Tool options
            </div>
            
            <div className="space-y-1">
              {menuItems.map((item, i) => {
                const Icon = item.icon;
                return (
                  <React.Fragment key={i}>
                    {item.divider && <div className="h-px bg-border my-1" />}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        item.onClick();
                        setIsOpen(false);
                      }}
                      className={`
                        w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-btn transition-colors group outline-none focus-visible:ring-2 focus-visible:ring-border-focus active:scale-[0.985] cursor-pointer
                        ${item.danger
                          ? "hov:bg-danger/10 text-danger-text"
                          : "hov:bg-surface-elevated text-text-2 hov:text-text"}
                      `}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="text-[13px] font-medium">{item.label}</span>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
