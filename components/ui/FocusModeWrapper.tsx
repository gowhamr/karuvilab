'use client';

import React, { ReactNode, useEffect, useRef } from 'react';
import { Maximize2 } from 'lucide-react';
import { useFullscreenContext } from '@/src/contexts/FullscreenContext';
import { useSettingsStore } from '@/src/store/settings/store';
import { FocusModeToolbar } from './FocusModeToolbar';
import { useFocusModeControls } from '@/src/contexts/FocusModeControlsContext';
import { useFocusTrap } from '@/src/lib/a11y/useFocusTrap';

interface FocusModeWrapperProps {
  toolId: string;
  toolName: string;
  children: ReactNode;
  showTrigger?: boolean;       // default true
  triggerPosition?: 'top-right' | 'bottom-right';  // default top-right
}

export function FocusModeWrapper({
  toolId,
  toolName,
  children,
  showTrigger = true,
  triggerPosition = 'top-right',
}: FocusModeWrapperProps) {
  const { displayMode, isFullscreen, enterFocus, enterDashboard, activeToolId, registerTool, unregisterTool, exit } = useFullscreenContext();
  const { controls } = useFocusModeControls();
  const { wordCount, charCount, lineCount, language, onFontSizeChange, onWrapToggle } = controls;
  const isThisToolFullscreen = isFullscreen && activeToolId === toolId;
  const isDashboard = displayMode === 'dashboard' && activeToolId === toolId;

  const overlayRef = useRef<HTMLDivElement>(null);

  // Keyboard navigation / Focus Trap
  useFocusTrap(overlayRef, isThisToolFullscreen);

  // Register tool when wrapper mounts so global key listeners know the active tool
  useEffect(() => {
    registerTool(toolId);
    return () => unregisterTool(toolId);
  }, [toolId, registerTool, unregisterTool]);

  // Persist last used tool
  useEffect(() => {
    if (isThisToolFullscreen) {
      useSettingsStore.getState().updateFocusMode({ lastUsedToolId: toolId });
    }
  }, [isThisToolFullscreen, toolId]);

  // Announce fullscreen entry to screen readers
  useEffect(() => {
    if (isThisToolFullscreen) {
      const announcement = document.createElement('div');
      announcement.setAttribute('role', 'status');
      announcement.setAttribute('aria-live', 'polite');
      announcement.className = 'sr-only';
      announcement.textContent = `${toolName} is now in focus mode. Press Escape to exit.`;
      document.body.appendChild(announcement);
      const timer = setTimeout(() => {
        if (document.body.contains(announcement)) {
          document.body.removeChild(announcement);
        }
      }, 3000);
      return () => {
        clearTimeout(timer);
        if (document.body.contains(announcement)) {
          document.body.removeChild(announcement);
        }
      };
    }
  }, [isThisToolFullscreen, toolName]);

  return (
    <div
      ref={overlayRef}
      role={isThisToolFullscreen ? "dialog" : undefined}
      aria-modal={isThisToolFullscreen ? "true" : undefined}
      aria-label={isThisToolFullscreen ? `${toolName} — Focus Mode` : undefined}
      className={
        isThisToolFullscreen
          ? "fixed inset-0 z-modal bg-bg flex flex-col h-screen w-screen overflow-hidden"
          : "relative group/focus"
      }
    >
      {/* Normal mode — show enter buttons (desktop/keyboard; mobile exposes Fullscreen in ToolMoreMenu) */}
      {!isThisToolFullscreen && showTrigger && (
        <div className={`
            hidden sm:flex absolute z-content
            ${triggerPosition === 'top-right' ? '-top-12 right-0' : 'bottom-3 right-3'}
            items-center gap-1.5 opacity-0 pointer-events-none group-hover/focus:opacity-100 group-hover/focus:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity duration-150
        `}>
          <button
            type="button"
            onClick={() => enterFocus(toolId)}
            aria-label="Enter focus mode (f)"
            title="Focus mode (f)"
            className="min-h-11 min-w-11 flex items-center gap-1.5 px-3 py-2 rounded-btn bg-surface border border-border text-text-2 hov:text-text hov:bg-surface-elevated text-[13px] font-medium cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <span>Focus</span>
            <kbd className="hidden md:inline text-[13px] px-1.5 py-0.5 bg-bg border border-border rounded font-mono text-text-muted">F</kbd>
          </button>
          <button
            type="button"
            onClick={() => enterDashboard(toolId)}
            aria-label="Enter dashboard mode (F11)"
            title="Dashboard mode (F11)"
            className="min-h-11 min-w-11 flex items-center gap-1.5 px-3 py-2 rounded-btn bg-surface border border-border text-text-2 hov:text-text hov:bg-surface-elevated text-[13px] font-medium cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Dashboard</span>
            <kbd className="hidden md:inline text-[13px] px-1.5 py-0.5 bg-bg border border-border rounded font-mono text-text-muted">F11</kbd>
          </button>
        </div>
      )}

      {/* Minimal toolbar - hidden in dashboard mode */}
      {isThisToolFullscreen && !isDashboard && (
        <FocusModeToolbar
          toolId={toolId}
          toolName={toolName}
          wordCount={wordCount}
          charCount={charCount}
          lineCount={lineCount}
          language={language}
          onFontSizeChange={onFontSizeChange}
          onWrapToggle={onWrapToggle}
        />
      )}

      {/* Floating Exit Button for Dashboard Mode */}
      {isDashboard && (
        <button
          type="button"
          onClick={exit}
          aria-label="Exit dashboard mode (Esc or F11)"
          title="Exit fullscreen (Esc or F11)"
          className="fixed top-3 right-3 z-dropdown min-h-11 min-w-11 flex items-center gap-1.5 px-3 py-2 rounded-btn bg-surface border border-border text-text-2 hov:text-text hov:bg-surface-elevated text-[13px] font-medium shadow-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5 rotate-180" aria-hidden="true" />
          <span className="hidden sm:inline">Exit fullscreen</span>
          <kbd className="hidden md:inline text-[13px] px-1.5 py-0.5 bg-bg border border-border rounded font-mono text-text-muted">Esc</kbd>
        </button>
      )}

      {/* Persistent tool content container */}
      <div className={
        isThisToolFullscreen
          ? `flex-1 flex flex-col min-h-0 w-full ${!isDashboard ? 'bg-bg p-4 md:p-6 overflow-auto' : 'p-2 sm:p-4 overflow-hidden'}`
          : "w-full"
      }>
        {children}
      </div>
    </div>
  );
}
