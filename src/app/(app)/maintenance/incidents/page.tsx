import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContext } from "@/lib/context";
import { formatDate, todayInKolkata } from "@/lib/time/format";
import { listIncidents } from "@/modules/maintenance/service";
import { IncidentForm } from "../_components/maint-forms";

export const metadata: Metadata = { title: "Incidents" };
const TONE: Record<string, Tone> = { MINOR: "neutral", MODERATE: "warn", SERIOUS: "bad" };

export default async function IncidentsPage() {
  const { propertyId } = await pageContext("maintenance.view");
  const rows = await listIncidents(propertyId);
  return (
    <div className="space-y-8">
      <Card><CardHeader><CardTitle className="text-base">Record an incident</CardTitle></CardHeader><CardContent><IncidentForm today={todayInKolkata()} /></CardContent></Card>
      <DataTable rows={rows} rowKey={(r) => r.id} empty={<p className="text-sm text-muted-foreground">No incidents recorded.</p>} columns={[
        { header: "Date", cell: (r) => formatDate(r.date) }, { header: "Kind", cell: (r) => r.kind },
        { header: "Severity", cell: (r) => <StatusBadge tone={TONE[r.severity]}>{r.severity.toLowerCase()}</StatusBadge> },
        { header: "What happened", cell: (r) => <div><p>{r.description}</p>{r.actionTaken && <p className="text-xs text-muted-foreground">Action: {r.actionTaken}</p>}</div> },
      ]} />
    </div>
  );
}
