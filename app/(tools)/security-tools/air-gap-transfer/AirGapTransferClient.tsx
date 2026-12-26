"use client";

import { useState } from "react";
import { QrCode, Camera } from "lucide-react";
import AirGapSenderPanel from "./AirGapSenderPanel";
import AirGapReceiverPanel from "./AirGapReceiverPanel";

type TransferRole = "send" | "receive";

export default function AirGapTransferClient() {
  const [role, setRole] = useState<TransferRole>("send");

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <div className="flex bg-surface border border-border p-1 rounded-2xl gap-1 w-full sm:w-fit" role="tablist" aria-label="Air-gap transfer mode">
        <button
          type="button"
          role="tab"
          aria-selected={role === "send"}
          onClick={() => setRole("send")}
          className={`flex-1 sm:flex-initial min-h-[44px] px-5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
            role === "send"
              ? "bg-primary text-primary-foreground"
              : "text-text-3 hover:text-text hover:bg-bg"
          }`}
        >
          <QrCode className="w-4 h-4" aria-hidden="true" />
          <span>Send (QR Sequence)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={role === "receive"}
          onClick={() => setRole("receive")}
          className={`flex-1 sm:flex-initial min-h-[44px] px-5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
            role === "receive"
              ? "bg-primary text-primary-foreground"
              : "text-text-3 hover:text-text hover:bg-bg"
          }`}
        >
          <Camera className="w-4 h-4" aria-hidden="true" />
          <span>Receive (Camera)</span>
        </button>
      </div>

      {role === "send" ? <AirGapSenderPanel /> : <AirGapReceiverPanel />}
    </div>
  );
}
