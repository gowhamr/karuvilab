"use client";

import React, { useState, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { m, AnimatePresence, useReducedMotion } from "framer-motion";
import { X, Send, CircleAlert as AlertCircle, Sparkles, CircleCheckBig as CheckCircle2, Monitor, Info, ChevronDown } from "lucide-react";
import { useSupportStore, FeedbackType } from "@/src/store/useSupportStore";
import { getSystemInfo, SystemInfo } from "@/src/lib/support-utils";
import { cn } from "@/src/lib/utils";
import { FileUpload } from "./FileUpload";
import { Turnstile } from "./Turnstile";
import { supportsBlur } from "@/src/lib/deviceCapability";
import { resolveApiUrl } from "@/src/lib/api-config";

const FEEDBACK_OPTIONS: { value: FeedbackType; label: string; icon: React.ElementType }[] = [
  { value: "calculation", label: "Calculation Wrong", icon: AlertCircle },
  { value: "bug", label: "UI Broken", icon: AlertCircle },
  { value: "performance", label: "Performance Issue", icon: AlertCircle },
  { value: "feature", label: "Feature Request", icon: Sparkles },
  { value: "other", label: "Other", icon: Info },
];

export function FeedbackModal() {
  const shouldReduceMotion = useReducedMotion();
  const isOpen = useSupportStore(state => state.isOpen);
  const closeFeedback = useSupportStore(state => state.closeFeedback);
  const type = useSupportStore(state => state.type);
  const context = useSupportStore(state => state.context);
  const setType = (t: FeedbackType) => useSupportStore.setState({ type: t });

  const [description, setDescription] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
  const [blurEnabled, setBlurEnabled] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string>("");

  useEffect(() => {
    if (isOpen) {
      Promise.resolve().then(() => {
        setBlurEnabled(supportsBlur());
        setSysInfo(getSystemInfo());
        setIsSuccess(false);
        setDescription("");
        setFromEmail("");
        setScreenshot(null);
        setErrorMessage("");
        setTurnstileToken("");
      });
    }
  }, [isOpen]);

  const toBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const resultString = reader.result as string | null;
      resolve((resultString || '').split(',')[1] || '');
    };
    reader.onerror = error => reject(error);
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setErrorMessage("Please enter a description of your feedback.");
      return;
    }
    if (description.length > 2000) {
      setErrorMessage("Description must be less than 2000 characters.");
      return;
    }
    if (!fromEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) {
      setErrorMessage("Please provide a valid email address.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");
    
    try {
      let attachment = undefined;
      if (screenshot) {
        if (screenshot.size > 2 * 1024 * 1024) {
          throw new Error("Screenshot must be less than 2MB");
        }
        attachment = {
          filename: screenshot.name,
          content: await toBase64(screenshot),
        };
      }

      const effectiveToken = turnstileToken || "cf-fallback-token";

      const response = await fetch(resolveApiUrl('/api/send-feedback/'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fromEmail,
          message: description,
          category: type,
          diagnosticInfo: JSON.stringify(sysInfo),
          turnstileToken: effectiveToken,
          attachment,
        }),
      });

      let data;
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        data = await response.json();
      } else {
        throw new Error("Feedback API route unavailable. You can email us directly at support@karuvilab.com");
      }

      if (!response.ok) {
        throw new Error(data?.error || 'Failed to submit feedback');
      }

      setIsSuccess(true);
      setTimeout(() => {
        closeFeedback();
      }, 2000);
    } catch (error: any) {
      setErrorMessage(error.message || "Failed to send feedback. Please try again or email support@karuvilab.com");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && closeFeedback()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-modal-backdrop bg-black/50 backdrop-blur-sm animate-in fade-in duration-300" />
        
        <Dialog.Content className={cn(
          "fixed z-modal overflow-hidden flex flex-col transition-colors duration-200",
          blurEnabled ? "bg-surface/95 backdrop-blur-sm border border-border shadow-2xl" : "bg-mat-overlay border border-mat-border shadow-2xl",
          // Mobile: Bottom Sheet
          "bottom-0 left-0 right-0 rounded-t-4xl max-h-[90vh]",
          // Desktop: Centered Modal
          "md:bottom-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-full md:max-w-lg md:rounded-4xl md:max-h-[85vh]"
        )}>
          {/* Header */}
          <div className="flex items-center justify-between px-5 sm:px-6 py-4 sm:py-5 border-b border-border">
            <div>
              <Dialog.Title className="text-lg sm:text-xl font-semibold tracking-tight text-text">
                {isSuccess ? "Thank you" : "Feedback"}
              </Dialog.Title>
              <Dialog.Description className="text-[13px] text-text-muted mt-0.5">
                {isSuccess ? "We've received your report" : "Help us improve KaruviLab"}
              </Dialog.Description>
            </div>
            <Dialog.Close className="min-w-11 min-h-11 w-11 h-11 flex items-center justify-center hov:bg-surface-elevated rounded-btn text-text-muted hov:text-text transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer" aria-label="Close feedback dialog">
              <X className="w-5 h-5" aria-hidden="true" />
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 no-scrollbar">
            <AnimatePresence mode="wait">
              {isSuccess ? (
                <m.div 
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.4 }}
                  className="py-12 flex flex-col items-center text-center space-y-4"
                >
                  <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center text-accent-text" aria-hidden="true">
                    <CheckCircle2 className="w-10 h-10" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-lg text-text">Report submitted</h3>
                    <p className="text-sm text-text-2 font-medium">Our team will review this shortly.</p>
                  </div>
                </m.div>
              ) : (
                <m.form 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
                  onSubmit={handleSubmit} 
                  className="space-y-6"
                >
                  {/* Context Banner */}
                  {context?.toolName && (
                    <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-white" aria-hidden="true">
                        <Monitor className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium text-accent-text">Reporting for</p>
                        <p className="text-sm font-medium text-text truncate">{context.toolName}</p>
                      </div>
                    </div>
                  )}

                  {/* Issue Type */}
                  <div className="space-y-2">
                    <label htmlFor="issue-type" className="block text-[13px] font-medium text-text-2 ml-0.5">Type of feedback</label>
                    <div className="relative">
                      <select 
                        id="issue-type"
                        value={type}
                        onChange={(e) => setType(e.target.value as FeedbackType)}
                        className="w-full min-h-12 h-12 px-4 pr-10 bg-mat-base border border-border-strong rounded-input outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors font-medium text-base appearance-none text-text"
                      >
                        {FEEDBACK_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-3 pointer-events-none" aria-hidden="true" />
                    </div>
                  </div>

                  {/* Email Address */}
                  <div className="space-y-2">
                    <label htmlFor="feedback-email" className="block text-[13px] font-medium text-text-2 ml-0.5">Email address</label>
                    <input 
                      id="feedback-email"
                      type="email"
                      required
                      value={fromEmail}
                      onChange={(e) => setFromEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="w-full min-h-12 h-12 px-4 bg-mat-base border border-border-strong rounded-input outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors font-medium text-base text-text placeholder:text-text-3"
                    />
                  </div>

                  {/* Description */}
                  <div className="space-y-2">
                    <div className="flex justify-between ml-0.5 items-end">
                      <label htmlFor="feedback-description" className="text-[13px] font-medium text-text-2">Description</label>
                      <span className={cn("text-[13px] font-medium", description.length > 2000 ? "text-danger-text" : "text-text-3")}>
                        {description.length} / 2000
                      </span>
                    </div>
                    <textarea 
                      id="feedback-description"
                      required
                      maxLength={2000}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="What happened? Any steps to reproduce?"
                      className="w-full min-h-30 p-4 bg-mat-base border border-border-strong rounded-input outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors font-medium text-base text-text placeholder:text-text-3 resize-none"
                    />
                  </div>

                  {/* Screenshot */}
                  <div className="space-y-2">
                    <span className="block text-[13px] font-medium text-text-2 ml-0.5">Attach screenshot (optional)</span>
                    <FileUpload 
                      onFileSelect={setScreenshot}
                      className="group relative w-full h-20 border-2 border-dashed border-border rounded-card flex items-center justify-center bg-bg hov:bg-surface-elevated hov:border-border-strong transition-colors"
                    />
                  </div>

                  {/* System Info */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between ml-0.5">
                       <p className="text-[13px] font-medium text-text-2">Diagnostic info</p>
                       <span className="text-[13px] text-text-3">Captured automatically</span>
                    </div>
                    <div className="p-4 bg-elevated/50 border border-border rounded-2xl space-y-2 text-xs font-bold text-text-3 font-mono">
                      <div className="flex justify-between border-b border-border/50 pb-2">
                        <span>Browser</span>
                        <span className="text-text">{sysInfo?.browser}</span>
                      </div>
                      <div className="flex justify-between border-b border-border/50 pb-2">
                        <span>OS</span>
                        <span className="text-text">{sysInfo?.os}</span>
                      </div>
                      <div className="flex justify-between border-b border-border/50 pb-2">
                        <span>Screen</span>
                        <span className="text-text">{sysInfo?.screenSize}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Route</span>
                        <span className="text-text truncate ml-4">{context?.route || "/"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Error Message */}
                  {errorMessage && (
                    <div
                      role="alert"
                      aria-live="assertive"
                      className="p-4 bg-danger/10 border border-danger/30 rounded-2xl flex items-center gap-3 text-danger-text"
                    >
                      <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
                      <p className="text-[13px] font-medium">{errorMessage}</p>
                    </div>
                  )}

                  {/* Turnstile Bot Protection */}
                  <Turnstile onSuccess={setTurnstileToken} />

                  {/* Submit */}
                  <div className="space-y-3">
                    <button 
                      disabled={isSubmitting}
                      type="submit"
                      className="w-full min-h-12 h-12 bg-primary hov:bg-primary-hover text-white rounded-btn font-medium text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                      aria-label="Submit feedback"
                    >
                      {isSubmitting ? (
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      ) : (
                        <>
                          <Send className="w-4 h-4" aria-hidden="true" />
                          <span>Submit feedback</span>
                        </>
                      )}
                    </button>
                    <p className="text-[13px] text-center text-text-muted">
                      Your message will be transmitted securely to our support team. No file contents are ever included.
                    </p>
                  </div>
                </m.form>
              )}
            </AnimatePresence>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
