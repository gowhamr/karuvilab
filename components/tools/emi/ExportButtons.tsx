"use client";

import React, { useState, useRef, useEffect } from "react";
import { Download, Printer } from "lucide-react";
import { AmortizationEntry } from "@/src/lib/emi-calculations";
import { formatCurrency } from "@/src/features/calculators/emi";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { useToast } from "@/components/ui/Toast";

interface ExportButtonsProps {
  schedule: AmortizationEntry[];
  loanName?: string;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Neutralize CSV formula injection (Excel/Sheets/Calc) and quote per RFC 4180
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function ExportButtons({ schedule, loanName = "Loan_Scenario" }: ExportButtonsProps) {
  const [isExporting, setIsExporting] = useState(false);
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();
  const revokeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (revokeTimerRef.current) clearTimeout(revokeTimerRef.current);
    };
  }, []);

  const exportToCSV = () => {
    if (schedule.length === 0) return;
    setIsExporting(true);
    let url: string | null = null;
    try {
      const headers = ["Month", "Year", "EMI", "Principal", "Interest", "Prepayment", "Balance"];
      const rows = schedule.map(e => [
        e.month,
        e.year,
        e.emi.toFixed(2),
        e.principal.toFixed(2),
        e.interest.toFixed(2),
        e.prepayment.toFixed(2),
        e.balance.toFixed(2)
      ]);

      const csvContent = [
        headers.map(escapeCsvCell).join(","),
        ...rows.map(r => r.map(escapeCsvCell).join(","))
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      url = createUrl(blob);
      const link = document.createElement("a");
      const date = new Date().toISOString().split('T')[0];
      const safeName = (loanName || "Loan_Scenario").replace(/[^a-zA-Z0-9_-]/g, "_");
      
      link.setAttribute("href", url);
      link.setAttribute("download", `${safeName}_${date}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      const urlToRevoke = url;
      if (revokeTimerRef.current) clearTimeout(revokeTimerRef.current);
      revokeTimerRef.current = setTimeout(() => revokeUrl(urlToRevoke), 1000);
      toast(`Exported ${schedule.length} schedule rows to CSV`);
    } catch {
      if (url) revokeUrl(url);
      toast("Unable to export CSV. Please try again.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    if (schedule.length === 0) return;
    window.print();
  };

  return (
    <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
      <button
        type="button"
        onClick={exportToCSV}
        disabled={isExporting || schedule.length === 0}
        className="w-full sm:w-auto min-h-11 flex items-center justify-center gap-2 px-5 py-2.5 bg-surface border border-border rounded-xl text-xs font-bold uppercase tracking-wider text-text-2 hover:border-blue hover:text-blue transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        aria-label="Export CSV amortization schedule"
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        <span>{isExporting ? "Preparing CSV..." : "Export CSV"}</span>
      </button>

      <button
        type="button"
        onClick={handlePrint}
        disabled={schedule.length === 0}
        className="w-full sm:w-auto min-h-11 flex items-center justify-center gap-2 px-5 py-2.5 bg-blue text-white rounded-xl text-xs font-bold uppercase tracking-wider active:scale-98 transition-transform duration-150 motion-reduce:transition-none motion-reduce:transform-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        aria-label="Print to PDF"
      >
        <Printer className="w-4 h-4" aria-hidden="true" />
        <span>Print to PDF</span>
      </button>

      {/* Full unvirtualized print schedule so Print-to-PDF includes every month */}
      {schedule.length > 0 && (
        <table className="hidden print-only w-full text-left border-collapse text-xs tabular-nums">
          <thead>
            <tr className="border-b-2 border-border">
              <th className="py-1.5 pr-3">Month</th>
              <th className="py-1.5 pr-3 text-right">Principal</th>
              <th className="py-1.5 pr-3 text-right">Interest</th>
              <th className="py-1.5 pr-3 text-right">Extra</th>
              <th className="py-1.5 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {schedule.map((e) => (
              <tr key={e.month} className="border-b border-border/40">
                <td className="py-1 pr-3">M{e.month}</td>
                <td className="py-1 pr-3 text-right">{formatCurrency(e.principal)}</td>
                <td className="py-1 pr-3 text-right">{formatCurrency(e.interest)}</td>
                <td className="py-1 pr-3 text-right">{e.prepayment > 0 ? formatCurrency(e.prepayment) : "—"}</td>
                <td className="py-1 text-right">{formatCurrency(e.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <style jsx global>{`
        @media print {
          nav, footer, .calculator-inputs, .action-buttons, .no-print, .amortisation-table {
            display: none !important;
          }
          .print-only {
            display: block !important;
          }
          table.print-only {
            display: table !important;
          }
          body {
            background: white !important;
            color: black !important;
          }
        }
      `}</style>
    </div>
  );
}
