'use client';

import React, { useState, useEffect } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Wifi, WifiOff, Shield, Activity, HardDrive, Database, Gauge, CloudOff } from 'lucide-react';
import { useNetworkQuality } from '@/src/lib/hooks';
import { findShellToolByPath } from '@/src/shell-registry';
import { usePathname } from 'next/navigation';
import { useSettingsStore } from '@/src/store/settings/store';

export function OfflineSyncIndicator() {
  const { isOnline, trueInternet, effectiveType, downlink, rtt } = useNetworkQuality();
  const pathname = usePathname();
  const developerMode = useSettingsStore(s => s.privacy.developerMode);
  const [mounted, setMounted] = useState(false);
  const [storageUsage, setStorageUsage] = useState<string | null>(null);

  useEffect(() => {
    Promise.resolve().then(() => {
      setMounted(true);
      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(estimate => {
          if (estimate.usage !== undefined) {
            const mb = (estimate.usage / (1024 * 1024)).toFixed(1);
            setStorageUsage(`${mb} MB used`);
          }
        }).catch(() => {});
      }
    });
  }, []);

  const currentTool = findShellToolByPath(pathname);
  const requiresNetwork = currentTool?.requiresNetwork;

  const isFullyOnline = isOnline && trueInternet;

  let status: 'online' | 'degraded' | 'cached' | 'offline' = 'online';
  if (mounted) {
    if (isOnline && !trueInternet) {
      status = 'degraded';
    } else if (!isOnline) {
      if (requiresNetwork) {
        status = 'offline';
      } else {
        status = 'cached';
      }
    }
  }

  if (!mounted) {
    return (
      <div className="w-11 h-11 rounded-xl bg-surface border border-border shimmer-wrapper opacity-50" />
    );
  }

  const statusConfig = {
    online: {
      dotColor: 'bg-success',
      label: 'Online',
      icon: Wifi,
      toneClass: 'text-text hov:text-accent-text',
      title: 'Online — Ready',
      desc: 'Internet connection detected. Both local tools and network-enabled utilities are ready.',
    },
    degraded: {
      dotColor: 'bg-primary',
      label: 'Local ready',
      icon: CloudOff,
      toneClass: 'text-text-2 hov:text-text',
      title: 'Local mode — No external internet',
      desc: 'Connected to a local network without external internet. Core local tools remain ready.',
    },
    cached: {
      dotColor: 'bg-primary',
      label: 'Ready offline',
      icon: HardDrive,
      toneClass: 'text-accent-text hov:text-text',
      title: 'Offline — Local cache active',
      desc: 'Working offline from your local cache. Core browser tools run without a connection.',
    },
    offline: {
      dotColor: 'bg-danger-bg',
      label: 'Offline',
      icon: WifiOff,
      toneClass: 'text-danger-text hov:text-danger-text',
      title: 'Offline — Network required',
      desc: 'No connection detected. This tool requires a live network connection to run.',
    },
  };

  const current = statusConfig[status];
  const Icon = current.icon;

  return (
    <div className="flex items-center gap-1.5 md:gap-2">
      <Popover.Root>
        <Popover.Trigger asChild>
          <button
            className={`
              w-11 h-11 md:w-auto md:min-h-11
              flex items-center justify-center gap-2
              px-0 md:px-3 rounded-xl
              bg-surface border border-border
              hov:bg-surface-elevated hov:border-border-strong transition-colors
              relative overflow-hidden group outline-none
              focus-visible:ring-2 focus-visible:ring-border-focus
              ${current.toneClass}
            `}
            title={current.title}
            aria-label={`Connection status: ${current.label}`}
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              {status === 'offline' && (
                <span className={`animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full opacity-75 ${current.dotColor}`} />
              )}
              <span className={`relative inline-flex rounded-full h-2 w-2 ${current.dotColor}`} />
            </span>
            <Icon className="w-4 h-4" aria-hidden="true" />
            <span className="hidden md:inline text-[13px] font-medium">{current.label}</span>
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={8}
            className="z-popover w-[340px] max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-card shadow-lg p-5 space-y-4 outline-none"
          >
            {/* Header Status */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[13px] font-medium text-text-muted">
                <span className={`w-2 h-2 rounded-full ${current.dotColor}`} aria-hidden="true" />
                <span>Sync status</span>
              </div>
              <h3 className="text-base font-medium text-text tracking-tight">{current.title}</h3>
              <p className="text-[13px] text-text-2 leading-relaxed">{current.desc}</p>
            </div>

            <div className="h-px bg-border" />

            {/* Current Tool Context & Cache Status */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 bg-bg border border-border rounded-lg space-y-1">
                <div className="flex items-center gap-1.5 text-success">
                  <Database className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-[13px] font-medium">Local storage</span>
                </div>
                <p className="text-[13px] text-text-2">{storageUsage || "Measuring..."}</p>
              </div>

              <div className="p-3 bg-bg border border-border rounded-lg space-y-1">
                <div className="flex items-center gap-1.5 text-accent-text">
                  <HardDrive className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-[13px] font-medium">{currentTool ? "Current tool" : "Current page"}</span>
                </div>
                <p className="text-[13px] text-text-2">
                  {currentTool ? (requiresNetwork ? "Uses network" : "Runs locally") : "Local shell"}
                </p>
              </div>
            </div>

            {/* Network Quality Metrics */}
            {isFullyOnline && (effectiveType || downlink !== null || rtt !== null) && (
              <div className="p-3 bg-bg border border-border rounded-lg space-y-2">
                <div className="flex items-center gap-1.5 text-text-2">
                  <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-[13px] font-medium">Network quality</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {effectiveType && (
                    <div>
                      <div className="text-[13px] text-text-muted font-medium mb-0.5">Type</div>
                      <div className="text-[13px] font-mono text-text">{effectiveType.toUpperCase()}</div>
                    </div>
                  )}
                  {downlink !== null && (
                    <div>
                      <div className="text-[13px] text-text-muted font-medium mb-0.5">Speed</div>
                      <div className="text-[13px] font-mono text-text">{downlink} Mbps</div>
                    </div>
                  )}
                  {rtt !== null && (
                    <div>
                      <div className="text-[13px] text-text-muted font-medium mb-0.5">Latency</div>
                      <div className="text-[13px] font-mono text-text">{rtt} ms</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Privacy Note */}
            <div className="flex items-start gap-3 p-3 bg-bg border border-border rounded-lg">
              <Shield className="w-4 h-4 text-success shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h4 className="text-[13px] font-medium text-text">Local-first core</h4>
                <p className="text-[13px] text-text-2 leading-relaxed">
                  Core file, PDF, image, and developer tools run locally in your browser. Network-enabled utilities and optional feedback submissions disclose when they connect.
                </p>
              </div>
            </div>

          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {developerMode && (
        <button
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('toggle-developer-panel'));
            }
          }}
          className="w-11 h-11 md:w-auto md:min-h-11 flex items-center justify-center gap-1.5 px-0 md:px-3 rounded-xl bg-surface border border-border hov:border-border-strong text-accent-text hov:bg-surface-elevated transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          title="Performance Inspector (Developer Mode)"
          aria-label="Open Performance Inspector"
        >
          <Gauge className="w-4 h-4 text-accent-text" aria-hidden="true" />
          <span className="hidden md:inline text-[13px] font-medium">Inspector</span>
        </button>
      )}
    </div>
  );
}
