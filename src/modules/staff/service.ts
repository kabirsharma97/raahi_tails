import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { opt, optDate, dateOf } from "@/lib/parse";
import { toYMD } from "@/domain/dates";
import { todayInKolkata } from "@/lib/time/format";
import { toDb } from "@/domain/money";
import { postSalary } from "@/domain/ledger/posting";
import { assertNotFuture, postTransaction, requirePaymentAccount, reverseTransaction } from "@/modules/ledger/service";
import { attendanceSchema, employeeSchema, leaveSchema, reasonSchema, salarySchema, taskSchema, type AttendanceInput, type EmployeeInput, type LeaveInput, type ReasonInput, type SalaryInput, type TaskInput } from "./schema";

/** Salary is only ever returned to callers who hold staff.salary. */
export async function listEmployees(propertyId: string, canSeeSalary: boolean, includeLeft = false) {
  const rows = await db.employee.findMany({ where: { propertyId, ...(includeLeft ? {} : { leftOn: null }) }, orderBy: [{ leftOn: "asc" }, { name: "asc" }] });
  return rows.map(({ monthlySalary, ...e }) => ({ ...e, monthlySalary: canSeeSalary ? monthlySalary : null }));
}

export async function createEmployee(actor: { id: string }, propertyId: string, raw: EmployeeInput, canSetSalary: boolean, ip?: string | null) {
  const i = employeeSchema.parse(raw);
  const e = await db.employee.create({ data: { propertyId, name: i.name, phone: opt(i.phone), jobTitle: i.jobTitle, joinedOn: dateOf(i.joinedOn), monthlySalary: canSetSalary ? opt(i.monthlySalary) : null, notes: opt(i.notes) } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Employee", entityId: e.id, after: { name: i.name, jobTitle: i.jobTitle }, ip });
}

export async function updateEmployee(actor: { id: string }, propertyId: string, id: string, raw: EmployeeInput, canSetSalary: boolean, ip?: string | null) {
  const i = employeeSchema.parse(raw);
  const e = await db.employee.findFirst({ where: { id, propertyId } });
  if (!e) throw new AppError("Employee not found.");
  await db.employee.update({ where: { id }, data: { name: i.name, phone: opt(i.phone), jobTitle: i.jobTitle, joinedOn: dateOf(i.joinedOn), notes: opt(i.notes), ...(canSetSalary ? { monthlySalary: opt(i.monthlySalary) } : {}) } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "Employee", entityId: id, before: { name: e.name, jobTitle: e.jobTitle }, after: { name: i.name, jobTitle: i.jobTitle, salaryChanged: canSetSalary && opt(i.monthlySalary) !== (e.monthlySalary?.toFixed(2) ?? null) }, ip });
}

export async function endEmployment(actor: { id: string }, propertyId: string, id: string, date: string, ip?: string | null) {
  const e = await db.employee.findFirst({ where: { id, propertyId, leftOn: null } });
  if (!e) throw new AppError("Employee not found.");
  if (date < toYMD(e.joinedOn)) throw new AppError("The last day can't be before the joining date.");
  await db.employee.update({ where: { id }, data: { leftOn: dateOf(date) } });
  await audit(db, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "Employee", entityId: id, meta: { leftOn: date }, ip });
}

/** Marks a whole day at once. A blank status clears that employee's mark. */
export async function markAttendance(actor: { id: string }, propertyId: string, raw: AttendanceInput, ip?: string | null) {
  const i = attendanceSchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "Attendance");
  const ids = i.entries.map((e) => e.employeeId);
  const emps = await db.employee.findMany({ where: { propertyId, id: { in: ids } } });
  if (emps.length !== new Set(ids).size) throw new AppError("An employee was not found.");
  const date = dateOf(i.date);
  await db.$transaction(async (tx) => {
    for (const e of i.entries) {
      if (e.status === "") await tx.attendance.deleteMany({ where: { employeeId: e.employeeId, date } });
      else await tx.attendance.upsert({ where: { employeeId_date: { employeeId: e.employeeId, date } }, create: { employeeId: e.employeeId, date, status: e.status, markedById: actor.id }, update: { status: e.status, markedById: actor.id } });
    }
    await audit(tx, { actorId: actor.id, propertyId, action: "UPDATE", entityType: "Attendance", entityId: i.date, after: { marked: i.entries.filter((e) => e.status).length }, ip });
  });
}

export async function attendanceForDay(propertyId: string, date: string) {
  const rows = await db.attendance.findMany({ where: { date: dateOf(date), employee: { propertyId } } });
  return new Map(rows.map((r) => [r.employeeId, r.status]));
}
export async function attendanceForMonth(propertyId: string, month: string) {
  const start = dateOf(`${month}-01`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return db.attendance.findMany({ where: { employee: { propertyId }, date: { gte: start, lte: end } }, include: { employee: { select: { name: true } } }, orderBy: [{ date: "asc" }] });
}

export async function requestLeave(actor: { id: string }, propertyId: string, raw: LeaveInput, ip?: string | null) {
  const i = leaveSchema.parse(raw);
  if (!(await db.employee.findFirst({ where: { id: i.employeeId, propertyId, leftOn: null } }))) throw new AppError("Employee not found.");
  const l = await db.leaveRequest.create({ data: { employeeId: i.employeeId, startDate: dateOf(i.startDate), endDate: dateOf(i.endDate), kind: i.kind, reason: opt(i.reason) } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "LeaveRequest", entityId: l.id, after: { ...i }, ip });
}
export async function decideLeave(actor: { id: string }, propertyId: string, id: string, approve: boolean, ip?: string | null) {
  const r = await db.leaveRequest.updateMany({ where: { id, status: "PENDING", employee: { propertyId } }, data: { status: approve ? "APPROVED" : "REJECTED", decidedById: actor.id, decidedAt: new Date() } });
  if (r.count === 0) throw new AppError("Leave request not found or already decided.");
  await audit(db, { actorId: actor.id, propertyId, action: approve ? "APPROVE" : "REJECT", entityType: "LeaveRequest", entityId: id, ip });
}
export function listLeaves(propertyId: string) {
  return db.leaveRequest.findMany({ where: { employee: { propertyId } }, orderBy: [{ status: "asc" }, { startDate: "desc" }], take: 100, include: { employee: { select: { name: true } } } });
}

export async function paySalary(actor: { id: string }, propertyId: string, raw: SalaryInput, ip?: string | null) {
  const i = salarySchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "A salary payment");
  const e = await db.employee.findFirst({ where: { id: i.employeeId, propertyId } });
  if (!e) throw new AppError("Employee not found.");
  const { account, method } = await requirePaymentAccount(propertyId, i.paymentAccountId);
  return db.$transaction(async (tx) => {
    const p = await tx.salaryPayment.create({ data: { employeeId: e.id, month: i.month, amount: toDb(i.amount), date: dateOf(i.date), paymentAccountId: account.id, paymentMethod: method, note: opt(i.note), createdById: actor.id } });
    const t = await postTransaction(tx, { propertyId, date: dateOf(i.date), description: `Salary ${i.month} — ${e.name}`, paymentMethod: method, source: "SALARY", sourceId: p.id, createdById: actor.id, lines: postSalary({ amount: i.amount, paymentAccountCode: account.code, memo: `Salary ${i.month}` }) });
    await tx.salaryPayment.update({ where: { id: p.id }, data: { transactionId: t.id } });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "SalaryPayment", entityId: p.id, after: { employee: e.name, month: i.month, amount: i.amount }, ip });
    return p;
  });
}
export async function voidSalary(actor: { id: string }, propertyId: string, id: string, raw: ReasonInput, ip?: string | null) {
  const { reason } = reasonSchema.parse(raw);
  await db.$transaction(async (tx) => {
    const c = await tx.salaryPayment.updateMany({ where: { id, voidedAt: null, employee: { propertyId } }, data: { voidedAt: new Date(), voidedById: actor.id } });
    if (c.count === 0) throw new AppError("Payment not found or already voided.");
    const p = await tx.salaryPayment.findUniqueOrThrow({ where: { id } });
    if (p.transactionId) await reverseTransaction(tx, { transactionId: p.transactionId, propertyId, actorId: actor.id, reason, ip });
    await audit(tx, { actorId: actor.id, propertyId, action: "VOID", entityType: "SalaryPayment", entityId: id, before: { amount: p.amount.toFixed(), month: p.month }, meta: { reason }, ip });
  });
}
export function listSalaries(propertyId: string, month?: string) {
  return db.salaryPayment.findMany({ where: { employee: { propertyId }, ...(month ? { month } : {}) }, orderBy: [{ date: "desc" }], take: 200, include: { employee: { select: { name: true } } } });
}

// ------------------------------------------------------------ tasks
export async function createTask(actor: { id: string }, propertyId: string, raw: TaskInput, ip?: string | null) {
  const i = taskSchema.parse(raw);
  if (i.assigneeId && !(await db.user.findFirst({ where: { id: i.assigneeId, business: { properties: { some: { id: propertyId } } }, status: { not: "DISABLED" } } }))) throw new AppError("Assignee not found.");
  const t = await db.task.create({ data: { propertyId, title: i.title, details: opt(i.details), assigneeId: opt(i.assigneeId), dueDate: optDate(i.dueDate), createdById: actor.id } });
  await audit(db, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Task", entityId: t.id, after: { title: i.title, assigneeId: i.assigneeId }, ip });
}
/** Staff may close only tasks assigned to them; managers (staff.manage) may close any. */
export async function setTaskDone(actor: { id: string }, propertyId: string, id: string, done: boolean, canManage: boolean, ip?: string | null) {
  const t = await db.task.findFirst({ where: { id, propertyId } });
  if (!t || (!canManage && t.assigneeId !== actor.id)) throw new AppError("Task not found.");
  await db.task.update({ where: { id }, data: { status: done ? "DONE" : "OPEN", completedAt: done ? new Date() : null, completedById: done ? actor.id : null } });
  await audit(db, { actorId: actor.id, propertyId, action: done ? "COMPLETE" : "REOPEN", entityType: "Task", entityId: id, ip });
}
export function listTasks(propertyId: string, forUserId: string | null) {
  return db.task.findMany({ where: { propertyId, ...(forUserId ? { assigneeId: forUserId } : {}) }, orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }], take: 200 });
}
export function listAssignableUsers(businessId: string) {
  return db.user.findMany({ where: { businessId, status: { not: "DISABLED" } }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } });
}
