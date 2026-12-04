import type { Metadata } from "next";
import Link from "next/link";
import { CompareChart } from "@/components/planning/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { Notice } from "@/components/shared/notice";
import { pageContext } from "@/lib/context";
import { listScenarios } from "@/modules/planning/service";
import { assumptionsSchema } from "@/modules/planning/schema";
import { evaluate } from "@/modules/planning/view";
import type { Assumptions } from "@/domain/forecast/types";
import { Scale } from "lucide-react";

export const metadata: Metadata = { title: "Compare scenarios" };
const MAX = 4;

export default async function ComparePage({ searchParams }: PageProps<"/planning/compare">) {
  const { propertyId } = await pageContext("planning.view");
  const sp = await searchParams;
  const ids = (Array.isArray(sp.ids) ? sp.ids : sp.ids ? [sp.ids] : []).slice(0, MAX);
  const all = await listScenarios(propertyId);
  const chosen = ids.length ? all.filter((s) => ids.includes(s.id)) : all.slice(0, 3);
  if (chosen.length < 2) return <EmptyState icon={Scale} title="Pick at least two scenarios" description="Create a base, conservative and optimistic case, then compare them side by side." action={<Link href="/planning" className="text-primary underline">Back to scenarios</Link>} />;

  const evals = chosen.map((s) => ({ s, e: evaluate(assumptionsSchema.parse(s.assumptions) as Assumptions) }));
  const len = Math.min(...evals.map((x) => x.e.cash.length));
  const data = Array.from({ length: len }, (_, i) => ({ label: `Month ${i + 1}`, ...Object.fromEntries(evals.map((x, j) => [`s${j}`, x.e.cash[i]])) }));
  const metricNames = Object.keys(evals[0].e.lines);
  return (
    <div className="space-y-6">
      {ids.length > MAX && <Notice tone="warn">Showing the first {MAX} scenarios.</Notice>}
      <CompareChart data={data} names={evals.map((x) => x.s.name)} />
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground"><tr><th scope="col" className="px-3 py-2 text-left font-medium">Measure</th>{evals.map((x) => <th key={x.s.id} scope="col" className="px-3 py-2 text-right font-medium text-foreground">{x.s.name}</th>)}</tr></thead>
          <tbody className="divide-y">{metricNames.map((k) => <tr key={k}><th scope="row" className="px-3 py-2 text-left font-normal text-muted-foreground">{k}</th>{evals.map((x) => <td key={x.s.id} className="px-3 py-2 text-right tabular-nums">{x.e.lines[k]}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Estimates from each scenario’s saved assumptions; excludes GST and income tax. Open a scenario to see and change its assumptions.</p>
    </div>
  );
}
