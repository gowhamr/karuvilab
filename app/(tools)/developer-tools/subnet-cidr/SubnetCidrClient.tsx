"use client";

import { useState, useMemo } from "react";
import { Network, Split, ArrowRightLeft, Globe } from "lucide-react";
import { CopyButton } from "@/components/ui/CopyButton";
import {
  analyzeIpv4Cidr,
  analyzeIpv6Cidr,
  ipv4RangeToCidrs,
  splitIpv4Subnet,
  type Ipv4CidrInfo,
  type Ipv6CidrInfo,
} from "@/src/lib/subnet-cidr";

type NetworkTab = "ipv4" | "split" | "range" | "ipv6";

export default function SubnetCidrClient() {
  const [tab, setTab] = useState<NetworkTab>("ipv4");
  const [ipv4Input, setIpv4Input] = useState("192.168.1.10/24");
  const [splitCidr, setSplitCidr] = useState("10.0.0.0/24");
  const [splitPrefix, setSplitPrefix] = useState("26");
  const [rangeStart, setRangeStart] = useState("192.168.1.0");
  const [rangeEnd, setRangeEnd] = useState("192.168.1.7");
  const [ipv6Input, setIpv6Input] = useState("2001:0db8:0000:0000:0000:0000:0000:0001/48");

  const ipv4Result = useMemo<{ data?: Ipv4CidrInfo; error?: string }>(() => {
    try {
      return { data: analyzeIpv4Cidr(ipv4Input) };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : "Invalid IPv4 CIDR" };
    }
  }, [ipv4Input]);

  const splitResult = useMemo<{ data?: string[]; error?: string }>(() => {
    try {
      const target = Number(splitPrefix);
      return { data: splitIpv4Subnet(splitCidr, target, 1024) };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : "Invalid subnet split parameters" };
    }
  }, [splitCidr, splitPrefix]);

  const rangeResult = useMemo<{ data?: string[]; error?: string }>(() => {
    try {
      return { data: ipv4RangeToCidrs(rangeStart, rangeEnd) };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : "Invalid IPv4 range" };
    }
  }, [rangeStart, rangeEnd]);

  const ipv6Result = useMemo<{ data?: Ipv6CidrInfo; error?: string }>(() => {
    try {
      return { data: analyzeIpv6Cidr(ipv6Input) };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : "Invalid IPv6 CIDR" };
    }
  }, [ipv6Input]);

  const TABS: { id: NetworkTab; label: string; icon: typeof Network }[] = [
    { id: "ipv4", label: "IPv4 CIDR", icon: Network },
    { id: "split", label: "Split Subnet", icon: Split },
    { id: "range", label: "Range → CIDR", icon: ArrowRightLeft },
    { id: "ipv6", label: "IPv6 CIDR", icon: Globe },
  ];

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <div className="flex flex-wrap gap-1.5 bg-surface border border-border p-1.5 rounded-2xl w-full sm:w-fit" role="tablist" aria-label="Networking calculator modes">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                tab === t.id
                  ? "bg-primary text-primary-foreground"
                  : "text-text-3 hover:text-text hover:bg-bg"
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === "ipv4" && (
        <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="space-y-2">
            <label htmlFor="ipv4-cidr-input" className="text-xs font-bold text-text-2 block">
              IPv4 Address / CIDR Prefix (supports /0–/32, RFC 3021 /31)
            </label>
            <input
              id="ipv4-cidr-input"
              value={ipv4Input}
              onChange={(e) => setIpv4Input(e.target.value)}
              placeholder="192.168.1.10/24"
              spellCheck={false}
              className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
          </div>

          {ipv4Result.error ? (
            <div role="alert" className="p-3 rounded-xl bg-error/10 border border-error/20 text-error text-xs font-medium">
              {ipv4Result.error}
            </div>
          ) : ipv4Result.data && (
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { k: "Canonical CIDR", v: ipv4Result.data.cidr },
                { k: "Network Address", v: ipv4Result.data.network },
                { k: "Broadcast Address", v: ipv4Result.data.broadcast },
                { k: "Subnet Mask", v: ipv4Result.data.mask },
                { k: "Wildcard Mask", v: ipv4Result.data.wildcard },
                { k: "Usable Host Range", v: `${ipv4Result.data.firstHost} – ${ipv4Result.data.lastHost}` },
                { k: "Total Addresses", v: ipv4Result.data.totalAddresses.toLocaleString() },
                { k: "Usable Hosts", v: ipv4Result.data.usableHosts.toLocaleString() },
                { k: "Decimal (uint32)", v: ipv4Result.data.ipDecimal },
                { k: "Binary (dotted)", v: ipv4Result.data.ipBinary },
                { k: "Scope", v: ipv4Result.data.isLoopback ? "Loopback (127.0.0.0/8)" : ipv4Result.data.isPrivate ? "Private (RFC 1918)" : "Public / Other" },
              ].map((item) => (
                <div key={item.k} className="bg-bg border border-border rounded-xl p-3 min-w-0">
                  <dt className="text-[11px] uppercase tracking-wider text-text-3 font-semibold">{item.k}</dt>
                  <dd className="text-xs sm:text-sm font-mono font-bold text-text mt-1 break-all tabular-nums">
                    {item.v}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {tab === "split" && (
        <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="text-xs space-y-1 sm:col-span-2">
              <span className="font-bold text-text-2 block">Parent IPv4 CIDR</span>
              <input
                value={splitCidr}
                onChange={(e) => setSplitCidr(e.target.value)}
                placeholder="10.0.0.0/24"
                spellCheck={false}
                className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-bold text-text-2 block">Target Prefix (/)</span>
              <input
                type="number"
                min={0}
                max={32}
                value={splitPrefix}
                onChange={(e) => setSplitPrefix(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </label>
          </div>

          {splitResult.error ? (
            <div role="alert" className="p-3 rounded-xl bg-error/10 border border-error/20 text-error text-xs font-medium">
              {splitResult.error}
            </div>
          ) : splitResult.data && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-text">
                  {splitResult.data.length} Subnet{splitResult.data.length !== 1 ? "s" : ""} (max 1,024 shown)
                </span>
                <CopyButton text={splitResult.data.join("\n")} />
              </div>
              <pre className="p-3 rounded-xl bg-bg border border-border font-mono text-xs text-text-2 max-h-72 overflow-y-auto overflow-x-auto">
                {splitResult.data.join("\n")}
              </pre>
            </div>
          )}
        </div>
      )}

      {tab === "range" && (
        <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs space-y-1">
              <span className="font-bold text-text-2 block">Start IPv4 Address</span>
              <input
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                placeholder="192.168.1.0"
                spellCheck={false}
                className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </label>
            <label className="text-xs space-y-1">
              <span className="font-bold text-text-2 block">End IPv4 Address</span>
              <input
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                placeholder="192.168.1.7"
                spellCheck={false}
                className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </label>
          </div>

          {rangeResult.error ? (
            <div role="alert" className="p-3 rounded-xl bg-error/10 border border-error/20 text-error text-xs font-medium">
              {rangeResult.error}
            </div>
          ) : rangeResult.data && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-text">
                  Minimal Covering CIDRs ({rangeResult.data.length})
                </span>
                <CopyButton text={rangeResult.data.join("\n")} />
              </div>
              <pre className="p-3 rounded-xl bg-bg border border-border font-mono text-xs text-text-2 overflow-x-auto">
                {rangeResult.data.join("\n")}
              </pre>
            </div>
          )}
        </div>
      )}

      {tab === "ipv6" && (
        <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="space-y-2">
            <label htmlFor="ipv6-cidr-input" className="text-xs font-bold text-text-2 block">
              IPv6 Address / Prefix (RFC 5952 compressed &amp; 128-bit BigInt math)
            </label>
            <input
              id="ipv6-cidr-input"
              value={ipv6Input}
              onChange={(e) => setIpv6Input(e.target.value)}
              placeholder="2001:db8::1/48"
              spellCheck={false}
              className="w-full min-h-[44px] px-3 rounded-xl bg-bg border border-border font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
          </div>

          {ipv6Result.error ? (
            <div role="alert" className="p-3 rounded-xl bg-error/10 border border-error/20 text-error text-xs font-medium">
              {ipv6Result.error}
            </div>
          ) : ipv6Result.data && (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { k: "Canonical CIDR", v: ipv6Result.data.cidr },
                { k: "RFC 5952 Compressed", v: ipv6Result.data.compressed },
                { k: "Fully Expanded (32 hex)", v: ipv6Result.data.expanded },
                { k: "Network Start", v: ipv6Result.data.network },
                { k: "Network Last Address", v: ipv6Result.data.lastAddress },
                { k: "Total Addresses (2^(128-p))", v: ipv6Result.data.totalAddresses },
              ].map((item) => (
                <div key={item.k} className="bg-bg border border-border rounded-xl p-3 min-w-0">
                  <dt className="text-[11px] uppercase tracking-wider text-text-3 font-semibold">{item.k}</dt>
                  <dd className="text-xs sm:text-sm font-mono font-bold text-text mt-1 break-all tabular-nums">
                    {item.v}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
