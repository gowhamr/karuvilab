"use client";

import { useState, useCallback } from "react";
import { parseJwt, JwtParsed } from "@/src/lib/security/tokens";
import { Key, Clock, AlertCircle } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";

export default function OAuthClient() {
  const { toast } = useToast();
  const [tokenInput, setTokenInput] = useState("");
  const [parsed, setParsed] = useState<JwtParsed | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDecode = useCallback(() => {
    setError(null);
    setParsed(null);
    if (!tokenInput.trim()) {
      setError("Please paste an OAuth 2.0 / OIDC Bearer Token");
      return;
    }

    try {
      const res = parseJwt(tokenInput);
      setParsed(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OAuth Token structure');
    }
  }, [tokenInput]);

  return (
    <ToolWorkspace
      input={
        <div className="space-y-4">
          <ToolInput
            label="Paste OAuth 2.0 Bearer / ID Token:"
            id="oauth-token-input"
            rows={5}
            mono
            placeholder="eyJhY2Nlc3NfdG9rZW4iOi... or eyJhbGciOiJSUzI1Ni..."
            value={tokenInput}
            onChange={(val) => {
              if (val.length > 1 * 1024 * 1024) {
                toast("Input token exceeds 1MB limit", "error");
              } else {
                setTokenInput(val);
              }
            }}
          />

          <button
            id="oauth-decode-btn"
            type="button"
            onClick={handleDecode}
            className="w-full min-h-11 py-3 rounded-xl bg-primary text-white font-bold text-base flex items-center justify-center gap-2 hover:opacity-90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            <Key className="w-5 h-5" aria-hidden="true" />
            Decode OAuth Token
          </button>
        </div>
      }
      output={
        <div aria-live="polite" className="space-y-6 h-full flex flex-col">
          {error && (
            <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              {error}
            </div>
          )}

          {parsed && (
            <>
              {/* Status Banner */}
              <div className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                parsed.isExpired === undefined
                  ? 'bg-elevated border-border text-text'
                  : parsed.isExpired
                  ? 'bg-error/10 border-error/20 text-error'
                  : 'bg-success/10 border-success/20 text-success'
              }`}>
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="font-bold text-sm">
                    Status: {parsed.isExpired === undefined ? 'NO EXPIRY CLAIM' : parsed.isExpired ? 'EXPIRED TOKEN' : 'ACTIVE / VALID EXPIRATION'}
                  </span>
                </div>
                {parsed.expirationDate && (
                  <span className="text-xs font-mono tabular-nums">Exp: {parsed.expirationDate}</span>
                )}
              </div>

              <div className="flex flex-col gap-6 flex-1">
                <ToolResultArea
                  label="Header (JOSE Parameters)"
                  value={JSON.stringify(parsed.header, null, 2)}
                  language="json"
                />
                <ToolResultArea
                  label="Payload (OAuth Claims & Scopes)"
                  value={JSON.stringify(parsed.payload, null, 2)}
                  language="json"
                />
              </div>
            </>
          )}

          {!error && !parsed && (
            <div className="flex-1 flex items-center justify-center text-text-4 italic">
              Decoded token information will appear here...
            </div>
          )}
        </div>
      }
    />
  );
}
