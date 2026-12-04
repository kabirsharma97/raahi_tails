import { z, text, optText, moneyStr, optMoneyStr, dateStr, optDateStr } from "@/lib/zod";

export const employeeSchema = z.object({ name: text(100), phone: optText(30), jobTitle: text(80), joinedOn: dateStr, monthlySalary: optMoneyStr, notes: optText(1000) });
export type EmployeeInput = z.infer<typeof employeeSchema>;
export const attendanceSchema = z.object({ date: dateStr, entries: z.array(z.object({ employeeId: z.string().min(1), status: z.enum(["PRESENT", "HALF_DAY", "ABSENT", "LEAVE", ""]) })).max(200) });
export type AttendanceInput = z.infer<typeof attendanceSchema>;
export const leaveSchema = z.object({ employeeId: z.string().min(1, "Choose an employee"), startDate: dateStr, endDate: dateStr, kind: text(40), reason: optText(300) })
  .refine((v) => v.endDate >= v.startDate, { path: ["endDate"], message: "End date can't be before the start" });
export type LeaveInput = z.infer<typeof leaveSchema>;
export const salarySchema = z.object({ employeeId: z.string().min(1, "Choose an employee"), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month"), amount: moneyStr.refine((v) => Number(v) > 0, "Must be greater than zero"), date: dateStr, paymentAccountId: z.string().min(1, "Choose the account that paid"), note: optText(200) });
export type SalaryInput = z.infer<typeof salarySchema>;
export const taskSchema = z.object({ title: text(160), details: optText(1000), assigneeId: z.string(), dueDate: optDateStr });
export type TaskInput = z.infer<typeof taskSchema>;
export const reasonSchema = z.object({ reason: text(300) });
export type ReasonInput = z.infer<typeof reasonSchema>;
