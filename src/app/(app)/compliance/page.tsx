import type { Metadata } from "next";
import Link from "next/link";
import { Plus, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { RemindersPanel } from "@/components/reminders/reminders-panel";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { formatDate, todayInKolkata } from "@/lib/time/format";
import { toYMD } from "@/domain/dates";
import { CATEGORY_LABEL, STATUS_LABEL, complianceCounts, daysToExpiry, effectiveStatus } from "@/domain/compliance/status";
import { dueReminders, syncRemindersIfStale } from "@/modules/reminders/service";
import { StarterButton } from "./_components/small-actions";
import { categoryOptions, statusOptions } from "@/modules/compliance/fields";
import type { ComplianceCategory, ComplianceStatus } from "@prisma/client";

export const metadata: Metadata = { title: "Compliance register" };
const tone = (s: ComplianceStatus): Tone => ({ APPROVED: "good", RENEWAL_DUE: "warn", EXPIRED: "bad", UNDER_REVIEW: "info", APPLICATION_SUBMITTED: "info", DOCUMENTS_REQUIRED: "warn", NOT_STARTED: "neutral", NOT_APPLICABLE: "neutral" } as const)[s];

export default async function CompliancePage({ searchParams }: PageProps<"/compliance">) {
  const { auth, property, propertyId } = await pageContext("compliance.view");
  const sp = await searchParams;
  const category = typeof sp.category === "string" ? (sp.category as ComplianceCategory) : undefined;
  const statusFilter = typeof sp.status === "string" ? (sp.status as ComplianceStatus) : undefined;
  const manage = auth.can("compliance.manage");
  const today = todayInKolkata();
  await syncRemindersIfStale(propertyId, property.remindersSyncedAt);

  const all = await db.complianceItem.findMany({ where: { propertyId, archivedAt: null }, orderBy: [{ category: "asc" }, { name: "asc" }] });
  const view = all.map((c) => ({ c, eff: effectiveStatus({ status: c.status, applicability: c.applicability, expiryDate: c.expiryDate && toYMD(c.expiryDate), nextInspectionDate: c.nextInspectionDate && toYMD(c.nextInspectionDate) }, today) }));
  const rows = view.filter((v) => (!category || v.c.category === category) && (!statusFilter || v.eff === statusFilter));
  const counts = complianceCounts(all.map((c) => ({ status: c.status, applicability: c.applicability, expiryDate: c.expiryDate && toYMD(c.expiryDate), nextInspectionDate: c.nextInspectionDate && toYMD(c.nextInspectionDate) })), today);
  const reminders = (await dueReminders(propertyId)).filter((r) => r.sourceType === "ComplianceItem" || r.sourceType === "RecurringTask");

  const stat = (label: string, n: number, bad = false) => <Card><CardHeader className="pb-1"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle></CardHeader><CardContent><span className={`text-xl font-semibold ${bad && n ? "text-red-700" : ""}`}>{n}</span></CardContent></Card>;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {stat("Expired", counts.expired, true)}{stat("Renewal due ≤ 90 days", counts.expiringSoon)}{stat("Pending applications", counts.pendingApplications)}
        {stat("Documents required", counts.documentsRequired)}{stat("Inspections ≤ 30 days", counts.inspectionsSoon)}{stat("Applicability to confirm", counts.toConfirm)}
      </div>
      <section aria-labelledby="rem"><h2 id="rem" className="mb-3 text-lg font-semibold">Reminders</h2><RemindersPanel rows={reminders} canResolve={manage} /></section>

      <section aria-labelledby="reg" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="reg" className="text-lg font-semibold">Register</h2>
          <div className="flex flex-wrap items-end gap-2">
            <form className="flex flex-wrap items-end gap-2" action="/compliance">
              <select name="category" defaultValue={category ?? ""} aria-label="Filter by category" className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"><option value="">All categories</option>{categoryOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              <select name="status" defaultValue={statusFilter ?? ""} aria-label="Filter by status" className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"><option value="">All statuses</option>{statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              <button className={buttonVariants({ variant: "outline", size: "sm" })} type="submit">Filter</button>
            </form>
            {manage && <><StarterButton /><Link href="/compliance/new" className={buttonVariants()}><Plus aria-hidden /> Add item</Link></>}
          </div>
        </div>
        {all.length === 0 ? <EmptyState icon={ShieldCheck} title="Nothing tracked yet" description="Start with the starter checklist (one item per category, all marked “to confirm”) or add your own." action={manage && <StarterButton />} /> : (
          <DataTable rows={rows} rowKey={(r) => r.c.id} empty={<p className="text-sm text-muted-foreground">No items match these filters.</p>} columns={[
            { header: "Item", cell: (r) => <div><Link href={`/compliance/${r.c.id}`} className="font-medium text-primary hover:underline">{r.c.name}</Link><p className="text-xs text-muted-foreground">{CATEGORY_LABEL[r.c.category]}</p></div> },
            { header: "Status", cell: (r) => <div className="flex flex-col items-start gap-1"><StatusBadge tone={tone(r.eff)}>{STATUS_LABEL[r.eff]}</StatusBadge>{r.c.applicability === "TO_CONFIRM" && r.eff !== "NOT_APPLICABLE" && <span className="text-xs text-muted-foreground">applicability to confirm</span>}</div> },
            { header: "Authority / number", cell: (r) => <div><p>{r.c.authority ?? "—"}</p><p className="text-xs text-muted-foreground">{r.c.registrationNumber ?? ""}</p></div> },
            { header: "Expiry", cell: (r) => { const d = daysToExpiry({ expiryDate: r.c.expiryDate && toYMD(r.c.expiryDate) }, today); return r.c.expiryDate ? <div>{formatDate(r.c.expiryDate)}<p className={`text-xs ${d! < 0 ? "text-red-700" : "text-muted-foreground"}`}>{d! < 0 ? `${-d!} days ago` : `in ${d} days`}</p></div> : "—"; } },
            { header: "Next inspection", cell: (r) => formatDate(r.c.nextInspectionDate) },
            { header: "Responsible", cell: (r) => r.c.responsiblePerson ?? "—" },
          ]} />
        )}
      </section>
    </div>
  );
}
