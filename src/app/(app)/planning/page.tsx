import type { Metadata } from "next";
import Link from "next/link";
import { Calculator } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { pageContext } from "@/lib/context";
import { formatDate } from "@/lib/time/format";
import { listScenarios } from "@/modules/planning/service";
import { assumptionsSchema } from "@/modules/planning/schema";
import { evaluate } from "@/modules/planning/view";
import type { Assumptions } from "@/domain/forecast/types";
import { CreateScenarioForm } from "./_components/create-form";
import { ArchiveScenarioButton } from "./_components/archive-scenario";

export const metadata: Metadata = { title: "Financial planning" };
const KIND = { BASE: "Base", CONSERVATIVE: "Conservative", OPTIMISTIC: "Optimistic", CUSTOM: "Custom" } as const;

export default async function PlanningPage() {
  const { auth, propertyId } = await pageContext("planning.view");
  const manage = auth.can("planning.manage");
  const scenarios = await listScenarios(propertyId);
  const rows = scenarios.map((s) => ({ s, e: evaluate(assumptionsSchema.parse(s.assumptions) as Assumptions) }));
  return (
    <div className="space-y-6">
      {rows.length === 0 ? (
        <EmptyState icon={Calculator} title="No scenarios yet" description="Create a base case first. It starts from your recorded rent, loan, spend and assets (where available) plus illustrative placeholders you then replace." />
      ) : (
        <>
          <DataTable rows={rows} rowKey={(r) => r.s.id} columns={[
            { header: "Scenario", cell: (r) => <div><Link href={`/planning/${r.s.id}`} className="font-medium text-primary hover:underline">{r.s.name}</Link><p className="text-xs text-muted-foreground">Updated {formatDate(r.s.updatedAt)}</p></div> },
            { header: "Type", cell: (r) => <StatusBadge tone="info">{KIND[r.s.kind]}</StatusBadge> },
            { header: "Profit break-even", cell: (r) => r.e.headline.breakEven },
            { header: "Lowest cash", align: "right", cell: (r) => <span className={r.e.minCashNegative ? "text-red-700" : ""}>{r.e.headline.lowestCash}</span> },
            { header: "Cash at end", align: "right", cell: (r) => r.e.headline.endingCash },
            ...(manage ? [{ header: "", cell: (r: (typeof rows)[number]) => <ArchiveScenarioButton id={r.s.id} name={r.s.name} /> }] : []),
          ]} />
          <form action="/planning/compare" className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium">Compare:</span>
            {rows.map((r) => <label key={r.s.id} className="flex items-center gap-1.5"><input type="checkbox" name="ids" value={r.s.id} defaultChecked={rows.length <= 3} /> {r.s.name}</label>)}
            <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>Compare selected</button>
          </form>
        </>
      )}
      {manage && <Card><CardHeader><CardTitle className="text-base">Create a scenario</CardTitle></CardHeader><CardContent><CreateScenarioForm existing={scenarios.map((s) => ({ id: s.id, name: s.name }))} /></CardContent></Card>}
    </div>
  );
}
