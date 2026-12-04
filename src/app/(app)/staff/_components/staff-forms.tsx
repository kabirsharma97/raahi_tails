"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntityForm } from "@/components/forms/entity-form";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { VoidButton } from "@/components/shared/void-button";
import { selectCls } from "@/components/forms/simple";
import { employeeSchema, leaveSchema, salarySchema, taskSchema, type EmployeeInput, type LeaveInput, type SalaryInput, type TaskInput } from "@/modules/staff/schema";
import { createEmployeeAction, createTaskAction, decideLeaveAction, endEmploymentAction, markAttendanceAction, paySalaryAction, requestLeaveAction, setTaskDoneAction, voidSalaryAction } from "@/modules/staff/actions";

export function EmployeeForm({ canSalary, today }: { canSalary: boolean; today: string }) {
  return (
    <EntityForm<EmployeeInput> schema={employeeSchema} resetOnSuccess submitLabel="Add employee" successMessage="Employee added"
      defaults={{ name: "", phone: "", jobTitle: "", joinedOn: today, monthlySalary: "", notes: "" }}
      sections={[{ title: "New employee", fields: [
        { name: "name", label: "Name" }, { name: "jobTitle", label: "Role", placeholder: "Cook, Housekeeper…" }, { name: "phone", label: "Phone", type: "tel" }, { name: "joinedOn", label: "Joined on", type: "date" },
        ...(canSalary ? [{ name: "monthlySalary", label: "Monthly salary (₹)", type: "money" as const, hint: "Visible only to people with salary access." }] : []), { name: "notes", label: "Notes", span: 3 },
      ] }]}
      onSubmit={createEmployeeAction} />
  );
}
export function EndEmploymentButton({ id, name, today }: { id: string; name: string; today: string }) {
  return <ConfirmButton label="Mark as left" title={`Mark ${name} as left?`} description={`Their last day will be recorded as ${today}. History is kept.`} run={() => endEmploymentAction(id, today)} success="Updated" />;
}

const STATUS = [["PRESENT", "Present"], ["HALF_DAY", "Half day"], ["ABSENT", "Absent"], ["LEAVE", "On leave"]] as const;
export function AttendanceForm({ date, employees, initial }: { date: string; employees: { id: string; name: string; jobTitle: string }[]; initial: Record<string, string> }) {
  const router = useRouter();
  const [v, setV] = useState<Record<string, string>>(initial);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <div className="divide-y rounded-lg border bg-card">
        {employees.map((e) => (
          <div key={e.id} className="flex items-center justify-between gap-3 p-2">
            <div><p className="text-sm font-medium">{e.name}</p><p className="text-xs text-muted-foreground">{e.jobTitle}</p></div>
            <select aria-label={`Attendance for ${e.name}`} className={`${selectCls} max-w-40`} value={v[e.id] ?? ""} onChange={(x) => setV({ ...v, [e.id]: x.target.value })}><option value="">Not marked</option>{STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </div>
        ))}
      </div>
      <Button disabled={pending} onClick={() => start(async () => {
        const r = await markAttendanceAction({ date, entries: employees.map((e) => ({ employeeId: e.id, status: (v[e.id] ?? "") as "" })) });
        if (!r.ok) toast.error(r.message); else { toast.success("Attendance saved"); router.refresh(); }
      })}>{pending && <Loader2 className="animate-spin" aria-hidden />} Save attendance</Button>
    </div>
  );
}

export function LeaveForm({ employees, today }: { employees: { id: string; name: string }[]; today: string }) {
  return (
    <EntityForm<LeaveInput> schema={leaveSchema} resetOnSuccess submitLabel="Add leave request" successMessage="Leave request added" defaults={{ employeeId: "", startDate: today, endDate: today, kind: "Casual", reason: "" }}
      sections={[{ fields: [
        { name: "employeeId", label: "Employee", type: "select", options: [{ value: "", label: "Choose…" }, ...employees.map((e) => ({ value: e.id, label: e.name }))] },
        { name: "kind", label: "Type", placeholder: "Casual, Sick…" }, { name: "startDate", label: "First day", type: "date" }, { name: "endDate", label: "Last day", type: "date" }, { name: "reason", label: "Reason", span: 3 },
      ] }]}
      onSubmit={requestLeaveAction} />
  );
}
export function LeaveDecision({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (approve: boolean) => start(async () => { const r = await decideLeaveAction(id, approve); if (!r.ok) toast.error(r.message); else { toast.success(approve ? "Approved" : "Rejected"); router.refresh(); } });
  return <div className="flex gap-1"><Button size="xs" disabled={pending} onClick={() => go(true)}>Approve</Button><Button size="xs" variant="outline" disabled={pending} onClick={() => go(false)}>Reject</Button></div>;
}

export function SalaryForm({ employees, accounts, today }: { employees: { id: string; name: string }[]; accounts: { id: string; label: string }[]; today: string }) {
  return (
    <EntityForm<SalaryInput> schema={salarySchema} resetOnSuccess submitLabel="Record salary payment" successMessage="Salary recorded"
      defaults={{ employeeId: "", month: today.slice(0, 7), amount: "", date: today, paymentAccountId: accounts[0]?.id ?? "", note: "" }}
      sections={[{ description: "Records money actually paid. Provident fund, ESI and tax deductions are not calculated here — keep those with your accountant.", fields: [
        { name: "employeeId", label: "Employee", type: "select", options: [{ value: "", label: "Choose…" }, ...employees.map((e) => ({ value: e.id, label: e.name }))] },
        { name: "month", label: "Pay for month (YYYY-MM)", placeholder: "2026-12" }, { name: "amount", label: "Amount paid (₹)", type: "money" }, { name: "date", label: "Paid on", type: "date" },
        { name: "paymentAccountId", label: "Paid from", type: "select", options: accounts.map((a) => ({ value: a.id, label: a.label })) }, { name: "note", label: "Note" },
      ] }]}
      onSubmit={paySalaryAction} />
  );
}
export function VoidSalaryButton({ id }: { id: string }) {
  return <VoidButton title="Void this salary payment?" description="A reversing ledger entry is written; the original stays visible as voided." run={(reason) => voidSalaryAction(id, { reason })} />;
}

export function TaskForm({ users }: { users: { id: string; label: string }[] }) {
  return (
    <EntityForm<TaskInput> schema={taskSchema} resetOnSuccess submitLabel="Add task" successMessage="Task added" defaults={{ title: "", details: "", assigneeId: "", dueDate: "" }}
      sections={[{ fields: [
        { name: "title", label: "Task", span: 2 }, { name: "assigneeId", label: "Assign to", type: "select", options: [{ value: "", label: "Unassigned" }, ...users.map((u) => ({ value: u.id, label: u.label }))] },
        { name: "dueDate", label: "Due", type: "date" }, { name: "details", label: "Details", span: 2 },
      ] }]}
      onSubmit={createTaskAction} />
  );
}
export function TaskToggle({ id, done, title }: { id: string; done: boolean; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <input type="checkbox" className="size-4" aria-label={`${title} done`} checked={done} disabled={pending} onChange={(e) => start(async () => { const r = await setTaskDoneAction(id, e.target.checked); if (!r.ok) toast.error(r.message); else router.refresh(); })} />;
}
