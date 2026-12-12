import { Lock, ShieldCheck, UserMinus, Wifi, type LucideIcon } from "lucide-react";
import { cn } from "@/src/lib/utils";

export interface TrustBadgeProps {
  className?: string;
  requiresNetwork?: boolean | undefined;
}

interface BadgeItem {
  icon: LucideIcon;
  label: string;
  tone: string;
}

export function TrustBadges({ className = "", requiresNetwork = false }: TrustBadgeProps) {
  const badges: BadgeItem[] = [
    { icon: Lock, label: "Local-first processing", tone: "text-success" },
    { icon: ShieldCheck, label: "Browser runtime", tone: "text-accent-text" },
    ...(requiresNetwork
      ? [{ icon: Wifi, label: "Uses network requests", tone: "text-accent-text" }]
      : []),
    { icon: UserMinus, label: "No account needed", tone: "text-text-2" },
  ];

  return (
    <div className={cn("flex flex-wrap items-center gap-2.5 sm:gap-3", className)}>
      {badges.map((badge) => (
        <div
          key={badge.label}
          className="inline-flex items-center gap-2 px-3 py-1.5 bg-surface border border-border rounded-full"
        >
          <badge.icon className={cn("w-4 h-4 shrink-0", badge.tone)} aria-hidden="true" />
          <span className="text-[13px] font-medium leading-none text-text-2">
            {badge.label}
          </span>
        </div>
      ))}
    </div>
  );
}
