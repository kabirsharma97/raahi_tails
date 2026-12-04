import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ScoreBadge } from "@/components/shared/score-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { Notice } from "@/components/shared/notice";
import { buttonVariants } from "@/components/ui/button";
import { pageContext } from "@/lib/context";
import { formatINR } from "@/lib/time/format";
import { bestIndexes, type Better } from "@/domain/scouting/compare";
import { loadCandidates, type CandidateAnalysis } from "@/modules/scouting/service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Compare properties" };

type Row = { label: string; get: (a: CandidateAnalysis) => string | number | null; value?: (a: CandidateAnalysis) => string | number | null; better?: Better };
const num = (v: unknown) => (v === null || v === undefined ? null : Number(String(v)));
const money = (v: Parameters<typeof formatINR>[0]) => (v === null || v === undefined ? null : formatINR(v, { decimals: 0 }));
const tri = (v: string) => ({ YES: "Yes", NO: "No", UNKNOWN: "Unknown" })[v] ?? v;

const GROUPS: { title: string; rows: Row[] }[] = [
  { title: "Money", rows: [
    { label: "Asking monthly rent", get: (a) => money(a.c.askingMonthlyRent), value: (a) => num(a.c.askingMonthlyRent), better: "low" },
    { label: "Security deposit", get: (a) => money(a.c.securityDeposit), value: (a) => num(a.c.securityDeposit), better: "low" },
    { label: "Brokerage", get: (a) => money(a.c.brokerage), value: (a) => num(a.c.brokerage), better: "low" },
    { label: "Advance rent (months)", get: (a) => num(a.c.advanceRentMonths), value: (a) => num(a.c.advanceRentMonths), better: "low" },
    { label: "Upfront lease cash", get: (a) => (a.upfront.isZero() ? null : money(a.upfront)), value: (a) => (a.upfront.isZero() ? null : num(a.upfront.toFixed())), better: "low" },
    { label: "Your set-up cost estimate", get: (a) => money(a.c.estimatedSetupCost), value: (a) => num(a.c.estimatedSetupCost), better: "low" },
    { label: "Annual escalation %", get: (a) => num(a.c.annualEscalationPct), value: (a) => num(a.c.annualEscalationPct), better: "low" },
  ] },
  { title: "Lease terms", rows: [
    { label: "Lease duration (months)", get: (a) => a.c.leaseDurationMonths, value: (a) => a.c.leaseDurationMonths, better: "high" },
    { label: "Lock-in (months)", get: (a) => a.c.lockInMonths, value: (a) => a.c.lockInMonths, better: "low" },
    { label: "Notice period (months)", get: (a) => a.c.noticePeriodMonths, value: (a) => a.c.noticePeriodMonths, better: "low" },
  ] },
  { title: "Capacity", rows: [
    { label: "Private rooms", get: (a) => a.c.privateRooms, value: (a) => a.c.privateRooms, better: "high" },
    { label: "Apartments", get: (a) => a.c.apartments, value: (a) => a.c.apartments, better: "high" },
    { label: "Dormitories", get: (a) => a.c.dormitories, value: (a) => a.c.dormitories, better: "high" },
    { label: "Dorm beds", get: (a) => a.c.dormBeds, value: (a) => a.c.dormBeds, better: "high" },
    { label: "Bathrooms", get: (a) => a.c.bathrooms, value: (a) => a.c.bathrooms, better: "high" },
    { label: "Restaurant area (sq ft)", get: (a) => a.c.restaurantAreaSqft, value: (a) => a.c.restaurantAreaSqft, better: "high" },
    { label: "Restaurant seats", get: (a) => a.c.restaurantSeats, value: (a) => a.c.restaurantSeats, better: "high" },
    { label: "Parking", get: (a) => a.c.parkingCapacity, value: (a) => a.c.parkingCapacity, better: "high" },
  ] },
  { title: "Facilities and condition", rows: [
    { label: "Terrace", get: (a) => tri(a.c.terrace) }, { label: "Generator (kVA)", get: (a) => num(a.c.generatorKva), value: (a) => num(a.c.generatorKva), better: "high" },
    { label: "Water", get: (a) => tri(a.c.water) }, { label: "Internet", get: (a) => tri(a.c.internet) }, { label: "Condition", get: (a) => a.c.condition[0] + a.c.condition.slice(1).toLowerCase() },
  ] },
  { title: "Owner-stated (unverified)", rows: [
    { label: "Tourism registration claimed", get: (a) => tri(a.c.tourismRegistrationClaim) }, { label: "Building approvals claimed", get: (a) => tri(a.c.buildingApprovalsClaim) },
  ] },
];

export default async function ComparePage({ searchParams }: PageProps<"/scouting/compare">) {
  const { propertyId } = await pageContext("scouting.view");
  const sp = await searchParams;
  const ids = ([] as string[]).concat(sp.ids ?? []).slice(0, 5);
  const items = ids.length ? await loadCandidates(propertyId, ids) : [];
  const ordered = ids.map((i) => items.find((x) => x.c.id === i)).filter((x): x is CandidateAnalysis => !!x);

  if (ordered.length < 2) {
    return (<><PageHeader title="Compare properties" /><EmptyState title="Select at least two properties" description="Tick two to five candidates on the list, then choose “Compare selected”." action={<Link href="/scouting" className={buttonVariants({ variant: "outline" })}>Back to candidates</Link>} /></>);
  }

  const best = (r: Row) => (r.value && r.better ? bestIndexes(ordered.map((a) => r.value!(a)), r.better) : []);
  return (
    <>
      <PageHeader title="Compare properties" description="Highlighted cells are the most favourable value in that row (lower is better for costs, higher for capacity)." actions={<Link href="/scouting" className={buttonVariants({ variant: "outline", size: "sm" })}>Back</Link>} />
      <Notice>Comparison is based on asking terms and owner statements. Nothing here confirms legal approval of any property.</Notice>
      <div className="mt-4 overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-muted/60"><tr><th className="w-48 px-3 py-2 text-left text-xs uppercase tracking-wide text-muted-foreground">&nbsp;</th>{ordered.map((a) => <th key={a.c.id} className="px-3 py-2 text-left"><Link href={`/scouting/${a.c.id}`} className="font-semibold text-primary hover:underline">{a.c.name}</Link><p className="text-xs font-normal text-muted-foreground">{a.c.district ?? ""}</p></th>)}</tr></thead>
          <tbody>
            <tr className="border-t"><th scope="row" className="px-3 py-2 text-left font-medium">Screening score</th>{ordered.map((a) => <td key={a.c.id} className="px-3 py-2"><ScoreBadge score={a.ws.score?.toFixed(1) ?? null} coveragePct={a.ws.coveragePct.toFixed(0)} /></td>)}</tr>
            <tr className="border-t"><th scope="row" className="px-3 py-2 text-left font-medium">Open critical flags</th>{ordered.map((a) => { const n = a.auto.filter((f) => f.severity === "CRITICAL").length + a.c.flags.filter((f) => !f.resolved && f.severity === "CRITICAL").length; return <td key={a.c.id} className="px-3 py-2">{n ? <StatusBadge tone="bad">{n}</StatusBadge> : "0"}</td>; })}</tr>
            <tr className="border-t"><th scope="row" className="px-3 py-2 text-left font-medium">Documents missing</th>{ordered.map((a) => <td key={a.c.id} className="px-3 py-2">{a.missing.length}</td>)}</tr>
            {GROUPS.map((g) => (
              <Fragment key={g.title}>
                <tr className="border-t bg-muted/40"><th colSpan={ordered.length + 1} scope="colgroup" className="px-3 py-1.5 text-left text-xs uppercase tracking-wide text-muted-foreground">{g.title}</th></tr>
                {g.rows.map((r) => { const b = best(r); return (
                  <tr key={r.label} className="border-t"><th scope="row" className="px-3 py-2 text-left font-normal text-muted-foreground">{r.label}</th>
                    {ordered.map((a, i) => { const v = r.get(a); return <td key={a.c.id} className={cn("px-3 py-2 tabular-nums", b.includes(i) && "bg-emerald-50 font-medium text-emerald-900")}>{v === null || v === undefined || v === "" ? <span className="text-muted-foreground">—</span> : v}</td>; })}
                  </tr>); })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
