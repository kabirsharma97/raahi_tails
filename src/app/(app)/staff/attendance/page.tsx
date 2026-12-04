import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { pageContext } from "@/lib/context";
import { isYMD } from "@/domain/dates";
import { todayInKolkata } from "@/lib/time/format";
import { attendanceReport } from "@/modules/reports/service";
import { attendanceForDay, listEmployees } from "@/modules/staff/service";
import { AttendanceForm } from "../_components/staff-forms";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage({ searchParams }: PageProps<"/staff/attendance">) {
  const { auth, propertyId } = await pageContext("staff.view");
  const sp = await searchParams, today = todayInKolkata();
  const date = typeof sp.date === "string" && isYMD(sp.date) && sp.date <= today ? sp.date : today;
  const month = date.slice(0, 7);
  const [emps, marks, summary] = await Promise.all([listEmployees(propertyId, false), attendanceForDay(propertyId, date), attendanceReport(propertyId, `${month}-01`, date)]);
  const active = emps.filter((e) => e.joinedOn.toISOString().slice(0, 10) <= date);
  return (
    <div className="space-y-8">
      <form action="/staff/attendance" className="flex items-end gap-2"><label className="text-sm">Day <input type="date" name="date" max={today} defaultValue={date} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2 text-sm" /></label><button className="h-8 rounded-lg border px-3 text-sm">Show</button></form>
      {auth.can("staff.manage") ? <AttendanceForm key={date} date={date} employees={active.map((e) => ({ id: e.id, name: e.name, jobTitle: e.jobTitle }))} initial={Object.fromEntries(active.map((e) => [e.id, marks.get(e.id) ?? ""]))} /> : <p className="text-sm text-muted-foreground">Only managers can mark attendance.</p>}
      <section className="space-y-2"><h2 className="text-lg font-semibold">Month so far ({month})</h2>
        <DataTable rows={summary} rowKey={(r) => r.id} empty={<p className="text-sm text-muted-foreground">No employees.</p>} columns={[
          { header: "Employee", cell: (r) => r.name }, { header: "Present", align: "right", cell: (r) => r.present }, { header: "Half days", align: "right", cell: (r) => r.halfDay },
          { header: "Absent", align: "right", cell: (r) => r.absent }, { header: "Leave", align: "right", cell: (r) => r.leave }, { header: "Days worked", align: "right", cell: (r) => r.daysWorked },
        ]} />
        <p className="text-xs text-muted-foreground">A half day counts as 0.5 day worked. Leave is reported separately; whether it is paid is your policy.</p></section>
    </div>
  );
}
