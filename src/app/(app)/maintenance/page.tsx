import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContextAny } from "@/lib/context";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/time/format";
import { listAssignableUsers } from "@/modules/staff/service";
import { listTickets } from "@/modules/maintenance/service";
import { TicketControls, TicketForm } from "./_components/maint-forms";

export const metadata: Metadata = { title: "Repairs" };
const PRI: Record<string, Tone> = { LOW: "neutral", NORMAL: "info", HIGH: "warn", URGENT: "bad" };

export default async function RepairsPage() {
  const { auth, user, property, propertyId } = await pageContextAny(["maintenance.view", "maintenance.update_assigned"]);
  const manage = auth.can("maintenance.manage"), view = auth.can("maintenance.view");
  const [tickets, units, users] = await Promise.all([listTickets(propertyId, manage ? null : user.id), db.unit.findMany({ where: { propertyId, active: true }, select: { id: true, code: true }, orderBy: { code: "asc" } }), manage ? listAssignableUsers(property.businessId) : Promise.resolve([])]);
  const who = new Map(users.map((u) => [u.id, u.name]));
  return (
    <div className="space-y-8">
      <DataTable rows={tickets} rowKey={(t) => t.id} empty={<p className="text-sm text-muted-foreground">{manage ? "No repair issues logged." : "Nothing assigned to you."}</p>} columns={[
        { header: "Issue", cell: (t) => <div><p className={t.status === "DONE" ? "line-through opacity-60" : "font-medium"}>{t.title}</p><p className="text-xs text-muted-foreground">{t.unitCode ? `Room ${t.unitCode} · ` : ""}reported {formatDate(t.createdAt)}{t.details ? ` · ${t.details}` : ""}</p>{t.resolution && <p className="text-xs text-emerald-800">Done: {t.resolution}</p>}</div> },
        { header: "Priority", cell: (t) => <StatusBadge tone={PRI[t.priority]}>{t.priority.toLowerCase()}</StatusBadge> },
        ...(manage ? [{ header: "Assigned to", cell: (t: (typeof tickets)[number]) => (t.assigneeId ? who.get(t.assigneeId) ?? "—" : "Unassigned") }] : []),
        { header: "Status", cell: (t) => ((manage || t.assigneeId === user.id) ? <TicketControls key={`${t.id}-${t.status}`} id={t.id} status={t.status} /> : <StatusBadge>{t.status.replace("_", " ").toLowerCase()}</StatusBadge>) },
      ]} />
      {view && <Card><CardHeader><CardTitle className="text-base">Report an issue</CardTitle></CardHeader><CardContent><TicketForm canAssign={manage} units={units} users={users.map((u) => ({ id: u.id, label: `${u.name} (${u.role.toLowerCase()})` }))} /></CardContent></Card>}
    </div>
  );
}
