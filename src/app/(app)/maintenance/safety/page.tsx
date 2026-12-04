import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/shared/notice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContext } from "@/lib/context";
import { todayInKolkata } from "@/lib/time/format";
import { SAFETY_ITEMS, SEASONS } from "@/domain/maintenance/safety";
import { safetyFor } from "@/modules/maintenance/service";
import { SafetyItem } from "../_components/maint-forms";

export const metadata: Metadata = { title: "Seasonal safety" };

export default async function SafetyPage({ searchParams }: PageProps<"/maintenance/safety">) {
  const { auth, propertyId } = await pageContext("maintenance.view");
  const sp = await searchParams;
  const thisYear = Number(todayInKolkata().slice(0, 4));
  const year = typeof sp.year === "string" && /^\d{4}$/.test(sp.year) ? Number(sp.year) : thisYear;
  const rows = await safetyFor(propertyId, year);
  const done = new Set(rows.filter((r) => r.done).map((r) => `${r.season}/${r.itemKey}`));
  return (
    <div className="space-y-6">
      <Notice title="Practical prompts, not legal advice">These checklists help you prepare for each season. They are not a statement of what the law or your insurer requires, and ticking them is not a safety certificate. Confirm requirements with your local authority and insurer.</Notice>
      <p className="text-sm">Year: {[year - 1, year, year + 1].map((y) => <Link key={y} href={`/maintenance/safety?year=${y}`} className={`mx-1 ${y === year ? "font-semibold" : "text-primary underline-offset-4 hover:underline"}`}>{y}</Link>)}</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {SEASONS.map((s) => {
          const items = SAFETY_ITEMS[s.value], n = items.filter((i) => done.has(`${s.value}/${i.key}`)).length;
          return (
            <Card key={s.value}><CardHeader><CardTitle className="text-base">{s.label} <span className="text-sm font-normal text-muted-foreground">· {n}/{items.length}</span></CardTitle><p className="text-xs text-muted-foreground">{s.blurb}</p></CardHeader>
              <CardContent className="divide-y">{items.map((i) => <SafetyItem key={i.key} season={s.value} year={year} itemKey={i.key} text={i.text} done={done.has(`${s.value}/${i.key}`)} canEdit={auth.can("maintenance.manage")} />)}</CardContent></Card>
          );
        })}
      </div>
    </div>
  );
}
