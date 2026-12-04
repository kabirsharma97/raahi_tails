export type AttendanceStatus = "PRESENT" | "HALF_DAY" | "ABSENT" | "LEAVE";
export interface AttendanceSummary { present: number; halfDay: number; absent: number; leave: number; daysWorked: number; marked: number }
/** daysWorked counts a half day as 0.5. Paid-leave policy is the owner's; leave is reported separately, never added in. */
export function summariseAttendance(statuses: AttendanceStatus[]): AttendanceSummary {
  const c = { present: 0, halfDay: 0, absent: 0, leave: 0 };
  for (const s of statuses) { if (s === "PRESENT") c.present++; else if (s === "HALF_DAY") c.halfDay++; else if (s === "ABSENT") c.absent++; else c.leave++; }
  return { ...c, daysWorked: c.present + c.halfDay / 2, marked: statuses.length };
}
export const monthOf = (ymd: string) => ymd.slice(0, 7);
export const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
