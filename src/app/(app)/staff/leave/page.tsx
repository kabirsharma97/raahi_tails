import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContext } from "@/lib/context";
import { formatDate, todayInKolkata } from "@/lib/time/format";
import { listEmployees, listLeaves } from "@/modules/staff/service";
import { LeaveDecision, LeaveForm } from "../_components/staff-forms";

export const metadata: Metadata = { title: "Leave" };
const TONE: Record<string, Tone> = { PENDING: "warn", APPROVED: "good", REJECTED: "bad" };

export default async function LeavePage() {
  const { auth, propertyId } = await pageContext("staff.view");
  const manage = auth.can("staff.manage");
  const [leaves, emps] = await Promise.all([listLeaves(propertyId), listEmployees(propertyId, false)]);
  return (
    <div className="space-y-8">
      <DataTable rows={leaves} rowKey={(l) => l.id} empty={<p className="text-sm text-muted-foreground">No leave requests.</p>} columns={[
        { header: "Employee", cell: (l) => l.employee.name }, { header: "Dates", cell: (l) => `${formatDate(l.startDate)} → ${formatDate(l.endDate)}` },
        { header: "Type", cell: (l) => <div>{l.kind}{l.reason && <p className="text-xs text-muted-foreground">{l.reason}</p>}</div> },
        { header: "Status", cell: (l) => <StatusBadge tone={TONE[l.status]}>{l.status.toLowerCase()}</StatusBadge> },
        ...(manage ? [{ header: "", cell: (l: (typeof leaves)[number]) => (l.status === "PENDING" ? <LeaveDecision id={l.id} /> : null) }] : []),
      ]} />
      {manage && <Card><CardHeader><CardTitle className="text-base">Add a leave request</CardTitle></CardHeader><CardContent><LeaveForm today={todayInKolkata()} employees={emps.map((e) => ({ id: e.id, name: e.name }))} /></CardContent></Card>}
    </div>
  );
}
