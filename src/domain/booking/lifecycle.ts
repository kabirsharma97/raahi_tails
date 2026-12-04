import type { YMD } from "../dates";

export type BookingStatus = "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW";

export const TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["CHECKED_OUT"],
  CHECKED_OUT: [], CANCELLED: [], NO_SHOW: [],
};
export const canTransition = (from: BookingStatus, to: BookingStatus): boolean => TRANSITIONS[from].includes(to);
export const isOpen = (s: BookingStatus): boolean => s === "CONFIRMED" || s === "CHECKED_IN";

/** Check-in is allowed from the arrival date until the planned check-out date (exclusive). */
export function checkInProblem(b: { startDate: YMD; endDate: YMD }, today: YMD): string | null {
  if (today < b.startDate) return `Arrival is on ${b.startDate}. Change the booking dates first if the guest is arriving early.`;
  if (today >= b.endDate) return "The planned stay has already ended. Change the booking dates first.";
  return null;
}

/** An actual check-out date can be earlier than planned (shortens the stay) or later (extends it, if the unit is free). */
export function checkOutProblem(b: { startDate: YMD }, actual: YMD, today: YMD): string | null {
  if (actual <= b.startDate) return "Check-out must be after the check-in date. To cancel the stay, use cancel instead.";
  if (actual > today) return "Check-out can't be in the future.";
  return null;
}
