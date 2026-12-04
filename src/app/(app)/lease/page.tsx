import type { Metadata } from "next";
import { FileSignature } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Notice } from "@/components/shared/notice";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Attachments } from "@/components/files/attachments";
import { RemindersPanel } from "@/components/reminders/reminders-panel";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { addMonths, diffDays, toYMD } from "@/domain/dates";
import { dec } from "@/domain/money";
import { escalationDates, lockInEnd, monthlyRentAt, noticeDeadline, rentDueDates, totalRentOverTerm, type LeaseTerms } from "@/domain/lease/schedule";
import { LEASE_CLAUSES } from "@/domain/lease/clauses";
import { listAttachments } from "@/modules/files/service";
import { currentLease, leaseFormDefaults } from "@/modules/lease/service";
import { dueReminders, syncRemindersIfStale } from "@/modules/reminders/service";
import type { LeaseInput } from "@/modules/lease/schema";
import { ClauseChecklist } from "./_components/clause-checklist";
import { LeaseForm } from "./_components/lease-form";

export const metadata: Metadata = { title: "Lease Management" };

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <Card><CardHeader className="pb-1"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle></CardHeader><CardContent><p className="text-lg font-semibold tabular-nums">{value}</p>{sub && <p className="text-xs text-muted-foreground">{sub}</p>}</CardContent></Card>;
}

export default async function LeasePage({ searchParams }: PageProps<"/lease">) {
  const { auth, property, propertyId } = await pageContext("lease.view");
  const sp = await searchParams;
  const manage = auth.can("lease.manage");
  const lease = await currentLease(propertyId);
  const today = todayInKolkata();

  if (!lease) {
    const from = typeof sp.from === "string" ? await db.candidateProperty.findFirst({ where: { id: sp.from, propertyId } }) : null;
    const blank: LeaseInput = {
      status: "DRAFT", candidateId: from?.id ?? "", landlordName: from?.contactName ?? "", landlordPhone: from?.contactPhone ?? "", landlordEmail: from?.contactEmail ?? "", landlordAddress: "", premises: from ? [from.name, from.location].filter(Boolean).join(", ") : "",
      monthlyRent: from?.askingMonthlyRent?.toFixed(2) ?? "", securityDeposit: from?.securityDeposit?.toFixed(2) ?? "", rentFrequency: "MONTHLY", rentDueDay: "5", commencementDate: today,
      expiryDate: addMonths(today, (from?.leaseDurationMonths ?? 36)), lockInMonths: String(from?.lockInMonths ?? 0), noticePeriodMonths: String(from?.noticePeriodMonths ?? 0),
      escalationPct: from?.annualEscalationPct?.toFixed() ?? "", escalationEveryMonths: "12", escalationClause: "", renewalOptions: "", permittedActivities: "", terminationClauses: "", disasterClauses: "", depositRefundConditions: "", notes: "",
    };
    return (
      <>
        <PageHeader title="Lease Management" description="Lease terms, key dates, reminders and a clause checklist." />
        {manage ? (
          <div className="space-y-4">
            {from && <Notice title={`Pre-filled from “${from.name}”`}>These are the asking terms you recorded while scouting. Replace them with the agreed terms from the signed lease.</Notice>}
            <LeaseForm defaults={blank} />
          </div>
        ) : <EmptyState icon={FileSignature} title="No lease recorded yet" description="The owner or manager can add the lease." />}
      </>
    );
  }

  await syncRemindersIfStale(propertyId, property.remindersSyncedAt);
  const terms: LeaseTerms = { monthlyRent: lease.monthlyRent, rentFrequency: lease.rentFrequency, rentDueDay: lease.rentDueDay, commencementDate: toYMD(lease.commencementDate), expiryDate: toYMD(lease.expiryDate), lockInMonths: lease.lockInMonths, noticePeriodMonths: lease.noticePeriodMonths, escalationPct: lease.escalationPct, escalationEveryMonths: lease.escalationEveryMonths };
  const upcoming = rentDueDates(terms, today, addMonths(today, 12)).slice(0, 6);
  const escalations = escalationDates(terms).filter((d) => d >= today);
  const [files, reminders, depositAgg] = await Promise.all([
    listAttachments(propertyId, "Lease", lease.id),
    dueReminders(propertyId).then((r) => r.filter((x) => x.sourceType === "Lease")),
    db.setupExpense.aggregate({ where: { propertyId, category: "SECURITY_DEPOSIT", voidedAt: null }, _sum: { gross: true } }),
  ]);
  const paidDeposit = dec(depositAgg._sum.gross ?? 0);
  const clauseRows = LEASE_CLAUSES.map((c) => { const x = lease.clauses.find((k) => k.clauseKey === c.key); return { clauseKey: c.key, label: c.label, hint: c.hint, status: x?.status ?? ("NOT_REVIEWED" as const), reference: x?.reference ?? "", notes: x?.notes ?? "" }; });
  const nd = noticeDeadline(terms);

  return (
    <>
      <PageHeader title="Lease Management" description={`${lease.landlordName} · ${lease.premises?.split("\n")[0] ?? ""}`}
        actions={<StatusBadge tone={lease.status === "ACTIVE" ? "good" : lease.status === "DRAFT" ? "warn" : "neutral"}>{lease.status.toLowerCase()}</StatusBadge>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Rent in force today" value={formatINR(monthlyRentAt(terms, today), { decimals: 0 })} sub={`per month · due on day ${lease.rentDueDay}`} />
        <Fact label="Lock-in ends" value={formatDate(lockInEnd(terms))} sub={lease.lockInMonths ? `${diffDays(today, lockInEnd(terms))} days` : "No lock-in"} />
        <Fact label="Last day to give notice" value={formatDate(nd)} sub={`${lease.noticePeriodMonths} month notice`} />
        <Fact label="Lease expires" value={formatDate(lease.expiryDate)} sub={`${diffDays(today, toYMD(lease.expiryDate))} days left`} />
      </div>
      <div className="mb-6 text-sm text-muted-foreground">Total rent over the full term (with escalation, for planning): <strong className="text-foreground">{formatINR(totalRentOverTerm(terms), { decimals: 0 })}</strong>
        {" · "}Security deposit in lease: <strong className="text-foreground">{formatINR(lease.securityDeposit, { decimals: 0 })}</strong>
        {" · "}Deposit recorded as paid: <strong className={paidDeposit.equals(lease.securityDeposit) ? "text-foreground" : "text-amber-800"}>{formatINR(paidDeposit, { decimals: 0 })}</strong>
        {!paidDeposit.equals(lease.securityDeposit) && " (differs from the lease)"}</div>

      <div className="space-y-8">
        <section aria-labelledby="rem"><h2 id="rem" className="mb-3 text-lg font-semibold">Reminders</h2>
          <RemindersPanel rows={reminders} canResolve={manage} emptyText={lease.status === "ACTIVE" ? "No reminders due right now." : "Reminders start when the lease status is set to Active."} /></section>
        <section aria-labelledby="sched"><h2 id="sched" className="mb-3 text-lg font-semibold">Upcoming rent and escalations</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <DataTable rows={upcoming} rowKey={(r) => r.dueDate} empty={<p className="text-sm text-muted-foreground">No rent due in the next 12 months.</p>} columns={[{ header: "Rent due", cell: (r) => formatDate(r.dueDate) }, { header: "Covers", cell: (r) => `${r.periodMonths} month${r.periodMonths > 1 ? "s" : ""}` }, { header: "Amount", align: "right", cell: (r) => formatINR(r.amount) }]} />
            <DataTable rows={escalations} rowKey={(d) => d} empty={<p className="text-sm text-muted-foreground">No further escalations in the term.</p>} columns={[{ header: "Escalation date", cell: (d) => formatDate(d) }, { header: "New monthly rent", align: "right", cell: (d) => formatINR(monthlyRentAt(terms, d)) }]} />
          </div></section>
        <section aria-labelledby="cl"><h2 id="cl" className="mb-1 text-lg font-semibold">Clause checklist</h2>
          <div className="mb-3"><Notice title="A management checklist, not a legal opinion">Use it to track what you have checked in the lease. “Present” records that you found a clause — not that it is adequate or enforceable. Have a lawyer review the signed document; the app never labels a lease compliant.</Notice></div>
          <ClauseChecklist leaseId={lease.id} rows={clauseRows} readOnly={!manage} /></section>
        <section aria-labelledby="docs"><h2 id="docs" className="mb-3 text-lg font-semibold">Lease documents</h2>
          <Attachments entityType="Lease" entityId={lease.id} canManage={manage} docTypes={[{ type: "signed_lease", label: "Signed lease" }, { type: "draft_lease", label: "Draft" }, { type: "addendum", label: "Addendum / amendment" }, { type: "deposit_receipt", label: "Deposit receipt" }, { type: "landlord_documents", label: "Landlord's documents" }]}
            rows={files.map((f) => ({ id: f.id, fileName: f.fileName, docType: f.docType, sizeBytes: f.sizeBytes, createdAt: f.createdAt.toISOString() }))} /></section>
        <section aria-labelledby="terms"><h2 id="terms" className="mb-3 text-lg font-semibold">Lease terms</h2><LeaseForm leaseId={lease.id} defaults={leaseFormDefaults(lease)} readOnly={!manage} /></section>
      </div>
    </>
  );
}
