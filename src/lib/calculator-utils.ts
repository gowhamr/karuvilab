import Decimal from 'decimal.js';
import { blobManager } from './blob-manager';

export { Decimal };
export const d = (n: number | string | Decimal) => new Decimal(n);

export const formatINR = (n: number | Decimal, d = 0) => {
  const value = n instanceof Decimal ? n.toNumber() : n;
  return "₹" + value.toLocaleString("en-IN", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
};

export const formatPercent = (n: number | Decimal, d = 1) => {
  const value = n instanceof Decimal ? n.toNumber() : n;
  return value.toFixed(d) + "%";
};

export function syncStateToUrl(params: Record<string, any>) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    } else {
      url.searchParams.delete(key);
    }
  });
  window.history.replaceState({}, '', url.toString());
}

export function getInitialStateFromUrl<T extends Record<string, any>>(defaults: T): T {
  if (typeof window === 'undefined') return defaults;
  const searchParams = new URLSearchParams(window.location.search);
  const state = { ...defaults };
  Object.keys(defaults).forEach((key) => {
    const val = searchParams.get(key);
    if (val !== null) {
      if (typeof defaults[key] === 'number') {
        (state as any)[key] = Number(val);
      } else if (typeof defaults[key] === 'boolean') {
        (state as any)[key] = val === 'true';
      } else {
        (state as any)[key] = val;
      }
    }
  });
  return state;
}

export function exportToCSV(filename: string, headers: string[], rows: any[][]) {
  const escapeCsvCell = (val: unknown) => {
    const str = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csvContent = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map(row => row.map(escapeCsvCell).join(','))
  ].join('\n');
  
  const safeFilename = (filename || 'export.csv').replace(/[^a-zA-Z0-9._-]/g, '_');
  const url = `data:text/csv;charset=utf-8,${encodeURIComponent(csvContent)}`;
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", safeFilename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
