import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Users } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContextAny } from "@/lib/context";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { listEmployees } from "@/modules/staff/service";
import { EmployeeForm, EndEmploymentButton } from "./_components/staff-forms";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const { auth, propertyId } = await pageContextAny(["staff.view", "tasks.own"]);
  if (!auth.can("staff.view")) redirect("/staff/tasks");
  const salary = auth.can("staff.salary"), manage = auth.can("staff.manage"), today = todayInKolkata();
  const emps = await listEmployees(propertyId, salary);
  return (
    <div className="space-y-8">
      {emps.length === 0 ? <EmptyState icon={Users} title="No employees yet" description={manage ? "Add your team below." : "The manager adds employees here."} /> : (
        <DataTable rows={emps} rowKey={(e) => e.id} columns={[
          { header: "Name", cell: (e) => <div><p className="font-medium">{e.name}</p><p className="text-xs text-muted-foreground">{e.phone ?? ""}</p></div> },
          { header: "Role", cell: (e) => e.jobTitle }, { header: "Joined", cell: (e) => formatDate(e.joinedOn) },
          ...(salary ? [{ header: "Monthly salary", align: "right" as const, cell: (e: (typeof emps)[number]) => (e.monthlySalary ? formatINR(e.monthlySalary, { decimals: 0 }) : "—") }] : []),
          ...(manage ? [{ header: "", cell: (e: (typeof emps)[number]) => <EndEmploymentButton id={e.id} name={e.name} today={today} /> }] : []),
        ]} />
      )}
      {manage && <Card><CardHeader><CardTitle className="text-base">Add an employee</CardTitle></CardHeader><CardContent><EmployeeForm canSalary={salary} today={today} /></CardContent></Card>}
    </div>
  );
}
