"use client";

import { useState, useEffect, type ComponentType } from "react";
import { StatusBadge } from "@/components/system/StatusBadge";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import {
  Gauge, ArrowUp, RefreshCw, Activity, AlertTriangle,
  History, CheckCircle2, Video, Gamepad2, MonitorPlay, Wifi, SignalHigh, X
} from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { cn } from "@/src/lib/utils";
import { useToast } from "@/components/ui/Toast";
import { useSpeedTest, TestResult } from "./useSpeedTest";
import { SpeedGauge } from "./SpeedGauge";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

const PulseRing = ({ active }: { active: boolean }) => (
  <AnimatePresence>
    {active && (
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <m.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: [1, 1.4, 1.6], opacity: [0.6, 0.3, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
          className="absolute w-full h-full rounded-full border border-primary/40"
        />
      </div>
    )}
  </AnimatePresence>
);

export default function InternetSpeedTestClient() {
  const {
    status, ping, jitter, download, upload, error,
    startTest, cancelTest
  } = useSpeedTest();

  const [results, setResults] = useState<TestResult[]>([]);
  const { toast } = useToast();

  const handleStart = async () => {
    await startTest();
  };

  useEffect(() => {
    if (status === 'completed') {
      const newResult: TestResult = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        download,
        upload,
        ping,
        jitter,
      };
      Promise.resolve().then(() => {
        setResults(prev => [newResult, ...prev].slice(0, 10));
      });
      toast("Speed test completed!", "success");
    }
  }, [status, download, upload, ping, jitter, toast]);

  const isRunning = status !== 'idle' && status !== 'completed' && status !== 'error';

  return (
    <ToolWorkspace
      layout="stacked"
      input={
        <div className="relative space-y-12 pt-4">
          <div className="absolute -top-4 sm:-top-6 -left-4 sm:-left-6 w-[calc(100%+2rem)] sm:w-[calc(100%+3rem)] h-1 bg-gradient-to-r from-primary via-secondary to-primary opacity-20" />

          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="space-y-2 text-center md:text-left">
              <h2 className="text-sm font-black uppercase tracking-widest-2xl text-primary flex items-center justify-center md:justify-start gap-3">
                <Gauge className="w-4 h-4" aria-hidden="true" />
                Network Diagnostic
              </h2>
              <p className="text-text-3 text-xs font-bold uppercase tracking-wider">
                Live download, upload &amp; HTTP latency probes via Cloudflare test endpoints
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <StatusBadge status={status === 'completed' ? 'complete' : status === 'error' ? 'error' : status === 'idle' ? 'idle' : 'processing'} />
              <PrivacyBadge message="No telemetry or IP geolocation calls; tests run directly against Cloudflare" />
            </div>
          </div>

          <div className="flex flex-col items-center justify-center py-6 space-y-10 relative">
            <div className="relative">
              <PulseRing active={isRunning} />
              <SpeedGauge
                value={status === 'upload' ? upload : download}
                max={100}
                tone={status === 'upload' ? "success" : "primary"}
                label={status === 'upload' ? "Upload Mbps" : "Download Mbps"}
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-8 md:gap-20">
              <MetricSmall label="Ping" value={ping ? `${Math.round(ping)}ms` : '--'} icon={Activity} />
              <MetricSmall label="Jitter" value={jitter ? `${Math.round(jitter)}ms` : '--'} icon={SignalHigh} />
              <MetricSmall label="Upload" value={upload ? `${upload.toFixed(1)} Mbps` : '--'} icon={ArrowUp} color="text-success" />
            </div>

            <div className="pt-4">
              {!isRunning ? (
                <button
                  type="button"
                  onClick={handleStart}
                  className="group relative min-h-11 px-10 py-5 bg-primary text-light-text rounded-2xl font-black text-xl shadow-2xl hover:scale-105 transition-all active:scale-95 flex items-center gap-4 overflow-hidden cursor-pointer"
                  aria-label={status === 'idle' ? 'Start speed test' : 'Run speed test again'}
                >
                  <RefreshCw className="w-6 h-6 relative z-content" aria-hidden="true" />
                  <span className="relative z-content">{status === 'idle' ? 'Start Test' : 'Run Again'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={cancelTest}
                  className="min-h-11 px-10 py-5 bg-error/10 text-error border border-error/20 rounded-2xl font-black text-xl hover:bg-error/20 transition-all active:scale-95 flex items-center gap-4 cursor-pointer"
                >
                  <X className="w-6 h-6" aria-hidden="true" /> Stop Test
                </button>
              )}
            </div>
          </div>

          {error && (
            <div role="alert" className="p-6 bg-error/5 border border-error/20 rounded-3xl space-y-2">
              <div className="flex items-center gap-3 text-error">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                <span className="font-black text-sm uppercase tracking-wider">Diagnostic Error</span>
              </div>
              <p className="text-sm text-text-3 font-medium">{error}</p>
            </div>
          )}
        </div>
      }
      output={
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <IntelligenceCard icon={MonitorPlay} title="Streaming" requirement={25} current={download || null} desc="4K UHD quality." />
            <IntelligenceCard icon={Gamepad2} title="Gaming" requirement={50} current={ping || null} isLatency desc="Responsiveness for online play." />
            <IntelligenceCard icon={Video} title="Video Calls" requirement={5} current={upload || null} desc="HD clarity." />
            <IntelligenceCard icon={Wifi} title="Multi-Device" requirement={100} current={download || null} desc="Shared bandwidth." />
          </div>

          {results.length > 0 && (
            <div className="space-y-8 pt-4">
              <h2 className="text-xl font-black tracking-tight flex items-center gap-3">
                <History className="w-5 h-5 text-text-3" aria-hidden="true" /> Recent Diagnostic History
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-tiny font-black uppercase tracking-widest-lg text-text-3 border-b border-border">
                      <th className="py-4 px-4">Timestamp</th>
                      <th className="py-4 px-4">Download</th>
                      <th className="py-4 px-4">Upload</th>
                      <th className="py-4 px-4">Ping</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {results.map((res) => (
                      <tr key={res.id} className="group hover:bg-bg/50 transition-colors">
                        <td className="py-4 px-4 text-xs font-bold text-text-3">{new Date(res.timestamp).toLocaleTimeString()}</td>
                        <td className="py-4 px-4 font-mono text-sm text-primary">{res.download.toFixed(1)} <span className="text-tiny font-bold opacity-60">Mbps</span></td>
                        <td className="py-4 px-4 font-mono text-sm text-success">{res.upload.toFixed(1)} <span className="text-tiny font-bold opacity-60">Mbps</span></td>
                        <td className="py-4 px-4 font-mono text-sm text-text-2">{Math.round(res.ping)} <span className="text-tiny font-bold opacity-60">ms</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}

function MetricSmall({ label, value, icon: Icon, color = "text-text-2" }: {
  label: string;
  value: string;
  icon: ComponentType<{ className?: string }>;
  color?: string;
}) {
  return (
    <div className="flex flex-col items-center space-y-2 group">
      <div className="w-10 h-10 rounded-xl bg-bg border border-border flex items-center justify-center text-text-3 group-hover:text-primary transition-colors">
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="text-center">
        <p className="text-tiny font-black uppercase tracking-widest text-text-3">{label}</p>
        <p className={cn("text-xl font-black tracking-tight", color)}>{value}</p>
      </div>
    </div>
  );
}

function IntelligenceCard({ icon: Icon, title, requirement, current, isLatency, desc }: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  requirement: number;
  current: number | null;
  isLatency?: boolean;
  desc: string;
}) {
  const isReady = current !== null && (isLatency ? current <= requirement : current >= requirement);
  const status = current === null ? 'pending' : isReady ? 'yes' : 'no';

  return (
    <div className={cn(
      "bg-surface border p-6 rounded-4xl space-y-4 transition-all duration-500 relative overflow-hidden group",
      status === 'yes' ? "border-success/20 shadow-lg" : "border-border"
    )}>
      <div className="flex items-center justify-between relative z-content">
        <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-500", status === 'yes' ? "bg-success/10 text-success scale-110" : "bg-bg text-text-3")}>
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>
        {status !== 'pending' && (
          <div className={cn("px-3 py-1.5 rounded-xl text-tiny font-black uppercase tracking-widest flex items-center gap-2", status === 'yes' ? "bg-success text-light-text shadow-lg" : "bg-error/10 text-error")}>
            {status === 'yes' ? <><CheckCircle2 className="w-3 h-3" aria-hidden="true" /><span>Optimal</span></> : <><AlertTriangle className="w-3 h-3" aria-hidden="true" /><span>Limited</span></>}
          </div>
        )}
      </div>
      <div className="space-y-1 relative z-content">
        <h3 className="text-base font-black text-text tracking-tight">{title}</h3>
        <p className="text-xs text-text-3 leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}
