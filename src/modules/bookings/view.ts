import type { Tone } from "@/components/shared/status-badge";

export const STATUS_TONE: Record<string, Tone> = { CONFIRMED: "info", CHECKED_IN: "good", CHECKED_OUT: "neutral", CANCELLED: "bad", NO_SHOW: "bad" };
export const STATUS_LABEL: Record<string, string> = { CONFIRMED: "Confirmed", CHECKED_IN: "Checked in", CHECKED_OUT: "Checked out", CANCELLED: "Cancelled", NO_SHOW: "No-show" };
export const PAY_TONE: Record<string, Tone> = { PAID: "good", PARTIAL: "warn", UNPAID: "bad", NO_CHARGES: "neutral" };
export const PAY_LABEL: Record<string, string> = { PAID: "Paid", PARTIAL: "Part-paid", UNPAID: "Unpaid", NO_CHARGES: "—" };
