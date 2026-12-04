import type { Metadata } from "next";
import { CheckCircle2, Circle } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getCurrentProperty, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { RemindersPanel } from "@/components/reminders/reminders-panel";
import { dueReminders, syncRemindersIfStale } from "@/modules/reminders/service";
import { complianceCounts } from "@/domain/compliance/status";
import { summariseInvestment } from "@/domain/investment/summary";
import { toYMD } from "@/domain/dates";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import Link from "next/link";
import { NAV } from "@/config/nav";
import { permissionsFor } from "@/lib/rbac/permissions";
import { dashboard } from "@/modules/reports/service";
import { formatDate } from "@/lib/time/format";

export const metadata: Metadata = { title: "Overview" };

const MILESTONES = [
  { n: 1, title: "Foundation: auth, roles, layout", done: true },
  { n: 2, title: "Scouting, investment, lease, compliance", done: true },
  { n: 3, title: "Financial simulator and forecast", done: true },
  { n: 4, title: "Units, bookings, payments, front desk", done: true },
  { n: 5, title: "Café, inventory, ledger and GST", done: true },
  { n: 6, title: "Staff, maintenance, dashboard, reports", done: true },
  { n: 7, title: "Security, tests, performance, deployment", done: false },
];

export default async function OverviewPage() {
  const auth = await requirePermission("overview.view");
  const property = (await getCurrentProperty(auth.user.businessId))!;
  const perms = permissionsFor(auth.principal);
  const sections = NAV.filter((n) => perms.has(n.permission) && n.href !== "/" && (!n.stages || n.stages.includes(property.stage)));

  const canReminders = auth.can("lease.view") || auth.can("compliance.view");
  const today = todayInKolkata();
  if (canReminders) await syncRemindersIfStale(property.id, property.remindersSyncedAt);
  const reminders = canReminders ? (await dueReminders(property.id, 12)).filter((r) => (r.sourceType === "Lease" ? auth.can("lease.view") : auth.can("compliance.view"))) : [];
  const canManageReminders = auth.can("lease.manage") || auth.can("compliance.manage");
  const compliance = auth.can("compliance.view") ? await db.complianceItem.findMany({ where: { propertyId: property.id, archivedAt: null } }) : null;
  const counts = compliance && complianceCounts(compliance.map((c) => ({ status: c.status, applicability: c.applicability, expiryDate: c.expiryDate && toYMD(c.expiryDate), nextInspectionDate: c.nextInspectionDate && toYMD(c.nextInspectionDate) })), today);
  const inv = auth.can("investment.view")
    ? summariseInvestment(
        (await db.setupBudgetLine.findMany({ where: { propertyId: property.id } })).map((b) => ({ category: b.category, planned: b.plannedAmount })),
        (await db.setupExpense.findMany({ where: { propertyId: property.id, voidedAt: null } })).map((e) => ({ category: e.category, accountingClass: e.accountingClass, gross: e.gross, totalTax: e.totalTax, itcEligible: e.itcEligible })), [])
    : null;

  const live = property.stage === "LIVE" && auth.can("accommodation.view");
  const dash = live ? await dashboard(property.id, today, { money: auth.can("finance.sensitive") && auth.can("reports.financial"), gst: auth.can("gst.view"), ops: auth.can("reports.operational"), staff: auth.can("staff.view"), maint: auth.can("maintenance.view") }) : null;
  const inr = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 0 });
  const kpi = (label: string, value: string, href?: string, tone?: "bad") => (
    <div key={label} className="rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{label}</p><p className={`text-xl font-semibold tabular-nums ${tone === "bad" ? "text-red-700" : ""}`}>{href ? <Link href={href} className="hover:underline">{value}</Link> : value}</p></div>
  );

  return (
    <>
      <PageHeader title={`Welcome, ${auth.user.name.split(" ")[0]}`} description={`${property.name}${property.district ? ` · ${property.district}` : ""}`} />
      {dash && (
        <section aria-label="Today" className="mb-6 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpi("In house tonight", `${dash.inHouse} of ${dash.unitCount} rooms`, "/bookings")}
            {kpi("Arriving today", String(dash.arrivals.length), "/bookings")}
            {kpi("Leaving today", String(dash.departures.length), "/bookings")}
            {dash.ops && kpi("Occupancy, last 30 days", dash.ops.overall.occupancyPct ? `${dash.ops.overall.occupancyPct}%` : "—", "/reports")}
            {dash.ops && kpi("ADR, last 30 days", dash.ops.overall.adr ? inr(dash.ops.overall.adr) : "—", "/reports")}
            {dash.ops && kpi("RevPAR, last 30 days", dash.ops.overall.revPar ? inr(dash.ops.overall.revPar) : "—", "/reports")}
            {dash.fin && kpi("Revenue this month", inr(dash.fin.pnl.totalRevenue), "/reports/financial")}
            {dash.fin && kpi("Profit this month (before tax)", inr(dash.fin.pnl.netProfit), "/reports/financial", dash.fin.pnl.netProfit.isNegative() ? "bad" : undefined)}
            {dash.fin && kpi("Cash, bank and UPI", inr(dash.fin.totalCash), "/reports/financial")}
            {dash.fin && kpi("Guests owe you", inr(dash.fin.snapshot.receivables), "/reports/financial")}
            {dash.fin && auth.can("gst.view") && kpi("GST payable (net)", inr(dash.fin.snapshot.gstNet), "/ledger/gst")}
            {dash.openTickets !== null && kpi("Open repairs", String(dash.openTickets), "/maintenance", dash.openTickets > 0 ? "bad" : undefined)}
            {dash.lowStock !== null && kpi("Stock needing attention", String(dash.lowStock), "/inventory", dash.lowStock > 0 ? "bad" : undefined)}
            {dash.notMarked !== null && kpi("Attendance not marked today", String(dash.notMarked), "/staff/attendance")}
            {kpi("Tasks due or overdue", String(dash.tasksDue), "/staff/tasks")}
          </div>
          {(dash.arrivals.length > 0 || dash.departures.length > 0) && <p className="text-sm text-muted-foreground">{dash.arrivals.length > 0 && <>Arriving: {dash.arrivals.map((b) => b.guest).join(", ")}. </>}{dash.departures.length > 0 && <>Leaving: {dash.departures.map((b) => b.guest).join(", ")}.</>}</p>}
          <p className="text-xs text-muted-foreground">Figures are computed from your own records; nothing is estimated. Definitions are in Reports.</p>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Business stage</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Badge>{property.stage === "SETUP" ? "Phase 1 · Pre-opening / setup" : "Phase 2 · Live operations"}</Badge>
            {property.liveSince && <p className="text-muted-foreground">Live since {formatDate(property.liveSince)}</p>}
            <p className="text-muted-foreground">
              {property.stage === "SETUP"
                ? "Scouting, investment, lease and planning modules are active. Operations modules open when you switch to Live in Settings."
                : "Operations modules are active. Setup records remain available for budget-vs-actual tracking."}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Your access ({auth.user.role.toLowerCase()})</CardTitle></CardHeader>
          <CardContent>
            <ul className="flex flex-wrap gap-1.5">
              {sections.map((s) => <li key={s.href}><Badge variant="secondary">{s.label}</Badge></li>)}
            </ul>
          </CardContent>
        </Card>
        {canReminders && (
          <Card className="md:col-span-2">
            <CardHeader><CardTitle className="text-base">Needs your attention</CardTitle></CardHeader>
            <CardContent><RemindersPanel rows={reminders} canResolve={canManageReminders} emptyText="No rent, lease, licence or inspection reminders are due." /></CardContent>
          </Card>
        )}
        {inv && (
          <Card>
            <CardHeader><CardTitle className="text-base">Setup investment</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p>Planned: <strong className="tabular-nums">{formatINR(inv.totalPlanned, { decimals: 0 })}</strong></p>
              <p>Spent so far: <strong className="tabular-nums">{formatINR(inv.actualSpent, { decimals: 0 })}</strong></p>
              <p className={inv.remainingBudget.isNegative() ? "text-red-700" : ""}>{inv.remainingBudget.isNegative() ? "Over budget by" : "Remaining"}: <strong className="tabular-nums">{formatINR(inv.remainingBudget.abs(), { decimals: 0 })}</strong></p>
              <Link href="/investment" className="text-primary underline-offset-4 hover:underline">Open investment tracker</Link>
              <p className="pt-1 text-xs text-muted-foreground">Your plan and entries — not audited results.</p>
            </CardContent>
          </Card>
        )}
        {counts && (
          <Card>
            <CardHeader><CardTitle className="text-base">Compliance tracking</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className={counts.expired ? "text-red-700" : ""}>Expired: <strong>{counts.expired}</strong></p>
              <p>Renewal due within 90 days: <strong>{counts.expiringSoon}</strong></p>
              <p>Pending applications: <strong>{counts.pendingApplications}</strong></p>
              <p>Inspections within 30 days: <strong>{counts.inspectionsSoon}</strong></p>
              <Link href="/compliance" className="text-primary underline-offset-4 hover:underline">Open register</Link>
              <p className="pt-1 text-xs text-muted-foreground">Based on what you have recorded; not a statement of legal compliance.</p>
            </CardContent>
          </Card>
        )}
        <Card className="md:col-span-2">
          <CardHeader><CardTitle className="text-base">Build progress</CardTitle></CardHeader>
          <CardContent>
            <ol className="space-y-2 text-sm">
              {MILESTONES.map((m) => (
                <li key={m.n} className="flex items-center gap-2">
                  {m.done ? <CheckCircle2 className="size-4 text-primary" aria-label="done" /> : <Circle className="size-4 text-muted-foreground" aria-label="pending" />}
                  <span className={m.done ? "" : "text-muted-foreground"}>Milestone {m.n}: {m.title}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs text-muted-foreground">No figures are shown until real data exists.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
