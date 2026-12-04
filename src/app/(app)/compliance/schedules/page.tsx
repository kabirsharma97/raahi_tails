import type { Metadata } from "next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { formatDate, todayInKolkata } from "@/lib/time/format";
import { toYMD } from "@/domain/dates";
import { RecurringActions } from "../_components/row-actions";
import { RecurringForm } from "../_components/recurring-form";

export const metadata: Metadata = { title: "Recurring schedules" };

export default async function SchedulesPage() {
  const { auth, propertyId } = await pageContext("compliance.view");
  const manage = auth.can("compliance.manage");
  const today = todayInKolkata();
  const rows = await db.recurringTask.findMany({ where: { propertyId, active: true }, orderBy: { nextDueDate: "asc" } });
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">Recurring maintenance and inspection routines (generator service, fire-extinguisher checks, monsoon and winter safety checks, etc.). Marking one done schedules the next occurrence and reminders are created 7 and 1 day before each due date.</p>
      <DataTable rows={rows} rowKey={(t) => t.id} empty={<p className="text-sm text-muted-foreground">No recurring schedules yet.</p>} columns={[
        { header: "Task", cell: (t) => <div><p className="font-medium">{t.title}</p><p className="text-xs text-muted-foreground">{t.area ?? ""}{t.responsible ? ` · ${t.responsible}` : ""}</p></div> },
        { header: "Every", cell: (t) => `${t.everyMonths} mo` },
        { header: "Next due", cell: (t) => <span>{formatDate(t.nextDueDate)} {toYMD(t.nextDueDate) < today && <StatusBadge tone="bad">overdue</StatusBadge>}</span> },
        { header: "Last done", cell: (t) => formatDate(t.lastDoneDate) },
        ...(manage ? [{ header: "", cell: (t: (typeof rows)[number]) => <RecurringActions id={t.id} title={t.title} today={today} /> }] : []),
      ]} />
      {manage && <Card><CardHeader><CardTitle className="text-base">Add a recurring schedule</CardTitle></CardHeader><CardContent><RecurringForm today={today} /></CardContent></Card>}
    </div>
  );
}
