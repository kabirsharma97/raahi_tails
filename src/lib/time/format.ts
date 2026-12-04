/** Display helpers. Storage is UTC / DATE; everything shown to users is Asia/Kolkata + Indian conventions. */
import { dec, type DecimalInput } from "@/domain/money";

export const TZ = "Asia/Kolkata";

/** Indian digit grouping: 1234567.5 -> "₹12,34,567.50". */
export function formatINR(v: DecimalInput | null | undefined, opts: { compact?: boolean; decimals?: number } = {}): string {
  if (v === null || v === undefined) return "—";
  const d = dec(v);
  const decimals = opts.decimals ?? 2;
  const n = Number(d.toFixed(decimals)); // display only — never fed back into arithmetic
  if (opts.compact) {
    const abs = Math.abs(n);
    const sign = n < 0 ? "-" : "";
    if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);
}

/** "03 Dec 2026" */
export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: TZ }).format(date);
}

/** "03 Dec 2026, 4:05 pm" */
export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ,
  }).format(date);
}

/** Today's calendar date in Kolkata as YYYY-MM-DD (use for DATE columns, never `new Date().toISOString()`). */
export function todayInKolkata(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
