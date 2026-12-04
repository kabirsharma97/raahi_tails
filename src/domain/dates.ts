/**
 * Calendar-day arithmetic on "YYYY-MM-DD" strings. No time zones involved, so a lease date
 * can never shift by a day because of UTC/IST conversion.
 */
export type YMD = string;

const RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isYMD(s: string): boolean {
  const m = RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function parts(s: YMD): [number, number, number] {
  if (!isYMD(s)) throw new Error(`Invalid date: ${s}`);
  const m = RE.exec(s)!;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function toYMD(d: Date): YMD {
  return d.toISOString().slice(0, 10); // DATE columns come back as UTC midnight
}
export function fromYMD(s: YMD): Date {
  const [y, m, d] = parts(s);
  return new Date(Date.UTC(y, m - 1, d));
}
export function daysInMonth(y: number, m1: number): number {
  return new Date(Date.UTC(y, m1, 0)).getUTCDate();
}
export function addDays(s: YMD, n: number): YMD {
  return toYMD(new Date(fromYMD(s).getTime() + n * 86_400_000));
}
/** Adds calendar months, clamping to month end (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(s: YMD, n: number): YMD {
  const [y, m, d] = parts(s);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = total - ny * 12 + 1;
  const nd = Math.min(d, daysInMonth(ny, nm));
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}
/** Whole days from a to b (b − a). */
export function diffDays(a: YMD, b: YMD): number {
  return Math.round((fromYMD(b).getTime() - fromYMD(a).getTime()) / 86_400_000);
}
/**
 * Whole calendar months elapsed from a to b (floor). A month counts as complete when b reaches a's
 * day-of-month, or b is the last day of its month and a's day is beyond it (31 Jan → 28 Feb = 1 month).
 * Negative when b is before a.
 */
export function diffMonths(a: YMD, b: YMD): number {
  if (b < a) return -diffMonths(b, a);
  const [ay, am, ad] = parts(a);
  const [by, bm, bd] = parts(b);
  let n = (by - ay) * 12 + (bm - am);
  const monthEnd = bd === daysInMonth(by, bm);
  if (bd < ad && !monthEnd) n -= 1;
  return n;
}
export function minYMD(a: YMD, b: YMD): YMD {
  return a <= b ? a : b;
}
