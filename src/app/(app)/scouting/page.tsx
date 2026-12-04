import type { Metadata } from "next";
import Link from "next/link";
import { MapPinned, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { ScoreBadge } from "@/components/shared/score-badge";
import { SubNav } from "@/components/shared/sub-nav";
import { Notice } from "@/components/shared/notice";
import { Button, buttonVariants } from "@/components/ui/button";
import { pageContext } from "@/lib/context";
import { formatINR } from "@/lib/time/format";
import { loadCandidates } from "@/modules/scouting/service";
import { STATUS_OPTIONS } from "@/modules/scouting/fields";

export const metadata: Metadata = { title: "Property Scouting" };
const statusLabel = Object.fromEntries(STATUS_OPTIONS.map((o) => [o.value, o.label]));
const statusTone = { PROSPECT: "neutral", SHORTLISTED: "info", NEGOTIATING: "warn", SELECTED: "good", REJECTED: "bad" } as const;

export default async function ScoutingPage() {
  const { auth, propertyId } = await pageContext("scouting.view");
  const rows = await loadCandidates(propertyId);
  const canManage = auth.can("scouting.manage");

  return (
    <>
      <PageHeader title="Property Scouting" description="Candidate properties, weighted screening scorecard and red flags."
        actions={canManage && <Link href="/scouting/new" className={buttonVariants()}><Plus aria-hidden /> Add property</Link>} />
      <SubNav items={[{ href: "/scouting", label: "Candidates" }, { href: "/scouting/criteria", label: "Scorecard weights" }]} />
      <Notice title="A screening aid, not an approval">Scores and flags help you compare options. They never mean a property is legally approved or fit to operate; verify documents with the authorities and a lawyer.</Notice>
      <div className="mt-4">
        {rows.length === 0 ? (
          <EmptyState icon={MapPinned} title="No candidate properties yet" description="Add the properties you are considering, then score and compare them." action={canManage && <Link href="/scouting/new" className={buttonVariants()}>Add your first property</Link>} />
        ) : (
          <form action="/scouting/compare" className="space-y-3">
            <DataTable
              rows={rows}
              rowKey={(r) => r.c.id}
              columns={[
                { header: "Compare", cell: (r) => <input type="checkbox" name="ids" value={r.c.id} aria-label={`Compare ${r.c.name}`} className="size-4 accent-primary" /> },
                { header: "Property", cell: (r) => <div><Link href={`/scouting/${r.c.id}`} className="font-medium text-primary hover:underline">{r.c.name}</Link><p className="text-xs text-muted-foreground">{[r.c.location, r.c.district].filter(Boolean).join(", ") || "—"}</p></div> },
                { header: "Status", cell: (r) => <StatusBadge tone={statusTone[r.c.status]}>{statusLabel[r.c.status]}</StatusBadge> },
                { header: "Asking rent", align: "right", cell: (r) => (r.c.askingMonthlyRent ? formatINR(r.c.askingMonthlyRent, { decimals: 0 }) : "—") },
                { header: "Upfront lease cash", align: "right", cell: (r) => (r.upfront.isZero() ? "—" : formatINR(r.upfront, { decimals: 0 })) },
                { header: "Capacity", cell: (r) => `${r.c.privateRooms ?? 0} rooms · ${r.c.dormBeds ?? 0} beds` },
                { header: "Score", cell: (r) => <ScoreBadge score={r.ws.score?.toFixed(1) ?? null} coveragePct={r.ws.coveragePct.toFixed(0)} /> },
                { header: "Flags", cell: (r) => { const crit = r.auto.filter((f) => f.severity === "CRITICAL").length + r.c.flags.filter((f) => !f.resolved && f.severity === "CRITICAL").length; const warn = r.auto.length + r.c.flags.filter((f) => !f.resolved).length - crit; return <span className="flex gap-1">{crit > 0 && <StatusBadge tone="bad">{crit} critical</StatusBadge>}{warn > 0 && <StatusBadge tone="warn">{warn} warning</StatusBadge>}{crit + warn === 0 && "—"}</span>; } },
                { header: "Missing docs", align: "right", cell: (r) => r.missing.length },
              ]}
            />
            <Button type="submit" variant="outline">Compare selected side by side</Button>
          </form>
        )}
      </div>
    </>
  );
}
