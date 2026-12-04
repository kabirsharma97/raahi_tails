"use client";

import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/shared/notice";
import { CashChart, RevenueChart } from "@/components/planning/charts";
import { forecast } from "@/domain/forecast/engine";
import { summarise } from "@/domain/forecast/metrics";
import { sensitivityGrid } from "@/domain/forecast/scenarios";
import type { Assumptions, Metrics, MonthRow } from "@/domain/forecast/types";
import { formatINR } from "@/lib/time/format";
import { assumptionsSchema } from "@/modules/planning/schema";
import { ASSUMPTION_GROUPS, MONTH_NAMES, type AField } from "@/modules/planning/fields";
import { saveScenarioAction } from "@/modules/planning/actions";

const inr = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 0 });
const monthLabel = (ymd: string) => `${MONTH_NAMES[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}`;
const neg = (d: { isNegative(): boolean }) => (d.isNegative() ? "text-red-700" : "");

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "bad" }) {
  return <div className="rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{label}</p><p className={`text-lg font-semibold tabular-nums ${tone === "bad" ? "text-red-700" : ""}`}>{value}</p>{sub && <p className="text-xs text-muted-foreground">{sub}</p>}</div>;
}

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void; fmt: (n: number) => string }) {
  return (
    <label className="block text-sm"><span className="flex justify-between"><span>{label}</span><strong className="tabular-nums">{fmt(value)}</strong></span>
      <input type="range" className="mt-1 w-full accent-[var(--primary)]" min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} /></label>
  );
}

export function Simulator({ scenarioId, initialName, initialNotes, initial, canManage }: { scenarioId: string; initialName: string; initialNotes: string; initial: Assumptions; canManage: boolean }) {
  const router = useRouter();
  const [a, setA] = useState<Assumptions>(initial);
  const [name, setName] = useState(initialName);
  const [notes, setNotes] = useState(initialNotes);
  const [pending, start] = useTransition();
  const dirty = name !== initialName || notes !== initialNotes || JSON.stringify(a) !== JSON.stringify(initial);

  const set = <K extends keyof Assumptions>(k: K, v: Assumptions[K]) => setA((p) => ({ ...p, [k]: v }));
  const setField = (f: AField, raw: string) => set(f.key, (f.unit === "int" ? (raw.trim() === "" ? NaN : Number(raw)) : raw) as never);

  const parsed = useMemo(() => assumptionsSchema.safeParse(a), [a]);
  const errors = useMemo(() => {
    const m = new Map<string, string>();
    if (!parsed.success) for (const i of parsed.error.issues) { const k = i.path.join("."); if (!m.has(k)) m.set(k, i.message); }
    return m;
  }, [parsed]);

  const live = useDeferredValue(a);
  const result = useMemo<{ rows: MonthRow[]; m: Metrics } | { error: string }>(() => {
    if (!assumptionsSchema.safeParse(live).success) return { error: "Fix the highlighted inputs to see results." };
    try { const rows = forecast(live); return { rows, m: summarise(rows, live) }; } catch (e) { return { error: e instanceof Error ? e.message : "Could not compute." }; }
  }, [live]);
  const grid = useMemo(() => ("rows" in result ? sensitivityGrid(live, [-20, -10, 0, 10, 20], [-10, 0, 10]) : []), [live, result]);

  const when = (n: number | null, rows: MonthRow[]) => (n === null ? "Not within the forecast" : `Month ${n} · ${monthLabel(rows[n - 1].date)}`);
  const reserve = Number(a.minCashReserve) || 0;

  const save = () => start(async () => {
    const r = await saveScenarioAction(scenarioId, { name, notes, assumptions: a as never });
    if (!r.ok) toast.error(r.message); else { toast.success("Scenario saved"); router.refresh(); }
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      {/* ---------------- inputs */}
      <div className="space-y-3">
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <label className="block text-sm font-medium">Scenario name<Input className="mt-1" value={name} maxLength={80} disabled={!canManage} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block text-sm font-medium">Notes<Input className="mt-1" value={notes} maxLength={1000} disabled={!canManage} onChange={(e) => setNotes(e.target.value)} /></label>
          <label className="block text-sm font-medium">First forecast month<Input type="month" className="mt-1" disabled={!canManage} value={a.startMonth.slice(0, 7)} onChange={(e) => e.target.value && set("startMonth", `${e.target.value}-01`)} /></label>
          {errors.get("startMonth") && <p className="text-xs text-red-700">{errors.get("startMonth")}</p>}
          {canManage ? <Button onClick={save} disabled={pending || !dirty || !parsed.success || !name.trim()}>{pending && <Loader2 className="animate-spin" aria-hidden />} {dirty ? "Save scenario" : "Saved"}</Button> : <p className="text-xs text-muted-foreground">View only.</p>}
        </div>

        {ASSUMPTION_GROUPS.map((g, gi) => (
          <details key={g.title} open={gi === 0} className="rounded-lg border bg-card">
            <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">{g.title}</summary>
            <div className="space-y-2 border-t p-3">
              {g.description && <p className="text-xs text-muted-foreground">{g.description}</p>}
              {g.fields.map((f) => {
                const err = errors.get(f.key); const v = a[f.key];
                return (
                  <label key={f.key} className="block text-sm">{f.label}{f.unit === "pct" ? " (%)" : f.unit === "inr" ? " (₹)" : ""}
                    <Input inputMode="decimal" className="mt-1" aria-invalid={!!err} disabled={!canManage} value={typeof v === "number" && Number.isNaN(v) ? "" : String(v)} onChange={(e) => setField(f, e.target.value)} />
                    {err ? <span className="text-xs text-red-700">{err}</span> : f.hint ? <span className="text-xs text-muted-foreground">{f.hint}</span> : null}
                  </label>
                );
              })}
            </div>
          </details>
        ))}

        <details className="rounded-lg border bg-card">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Seasonality</summary>
          <div className="space-y-2 border-t p-3">
            <p className="text-xs text-muted-foreground">Multiplier on steady-state occupancy: 1 = average, 1.3 = busy, 0.5 = quiet. Occupancy never exceeds 100%.</p>
            <div className="grid grid-cols-3 gap-2">
              {MONTH_NAMES.map((mn, i) => (
                <label key={mn} className="text-xs">{mn}
                  <Input inputMode="decimal" aria-invalid={errors.has(`seasonality.${i}`)} disabled={!canManage} value={a.seasonality[i]} onChange={(e) => set("seasonality", a.seasonality.map((s, j) => (j === i ? e.target.value : s)))} /></label>
              ))}
            </div>
          </div>
        </details>

        <details className="rounded-lg border bg-card">
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">One-off cash outflows</summary>
          <div className="space-y-2 border-t p-3">
            <p className="text-xs text-muted-foreground">Lump sums such as a refurbishment or equipment. They reduce cash but are not part of monthly profit.</p>
            {a.oneOffs.map((o, i) => (
              <div key={i} className="grid grid-cols-[4rem_1fr_auto] items-end gap-2">
                <label className="text-xs">Month<Input inputMode="numeric" disabled={!canManage} value={Number.isNaN(o.month) ? "" : o.month} onChange={(e) => set("oneOffs", a.oneOffs.map((x, j) => (j === i ? { ...x, month: e.target.value === "" ? NaN : Number(e.target.value) } : x)))} /></label>
                <label className="text-xs">Amount (₹)<Input inputMode="decimal" disabled={!canManage} value={o.amount} onChange={(e) => set("oneOffs", a.oneOffs.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} /></label>
                {canManage && <Button size="icon-sm" variant="ghost" aria-label="Remove" onClick={() => set("oneOffs", a.oneOffs.filter((_, j) => j !== i))}><Trash2 /></Button>}
                <label className="col-span-3 text-xs">Label<Input disabled={!canManage} value={o.label} onChange={(e) => set("oneOffs", a.oneOffs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /></label>
                {["month", "amount", "label"].map((k) => errors.get(`oneOffs.${i}.${k}`)).filter(Boolean).map((m, n) => <p key={n} className="col-span-3 text-xs text-red-700">{m}</p>)}
              </div>
            ))}
            {canManage && a.oneOffs.length < 20 && <Button size="sm" variant="outline" onClick={() => set("oneOffs", [...a.oneOffs, { month: 1, amount: "0", label: "" }])}><Plus /> Add</Button>}
          </div>
        </details>
      </div>

      {/* ---------------- results */}
      <div className="space-y-6">
        <Notice title="Estimates, not actuals">Every figure is calculated from the assumptions on the left, excludes GST and income tax, and ignores working capital. Starting values are illustrative placeholders until you replace them with your own quotes and estimates.</Notice>

        <section aria-label="Quick levers" className="grid gap-4 rounded-lg border bg-card p-3 sm:grid-cols-3">
          <Slider label="Steady occupancy" value={Number(a.steadyOccupancyPct) || 0} min={0} max={100} step={1} fmt={(n) => `${n}%`} onChange={(n) => canManage && set("steadyOccupancyPct", String(n))} />
          <Slider label="Average daily rate" value={Number(a.adr) || 0} min={0} max={Math.max(10000, (Number(a.adr) || 0) * 2)} step={100} fmt={(n) => inr(n)} onChange={(n) => canManage && set("adr", String(n))} />
          <Slider label="Ramp-up months" value={a.rampMonths} min={0} max={24} step={1} fmt={(n) => `${n} mo`} onChange={(n) => canManage && set("rampMonths", n)} />
        </section>

        {"error" in result ? <Notice tone="warn">{result.error}</Notice> : <Results rows={result.rows} m={result.m} a={live} reserve={reserve} when={when} grid={grid} />}
      </div>
    </div>
  );
}

function Results({ rows, m, a, reserve, when, grid }: { rows: MonthRow[]; m: Metrics; a: Assumptions; reserve: number; when: (n: number | null, r: MonthRow[]) => string; grid: ReturnType<typeof sensitivityGrid> }) {
  const revData = rows.map((r) => ({ label: monthLabel(r.date), revenue: r.revenue.toNumber(), ebitda: r.ebitda.toNumber() }));
  const cashData = rows.map((r) => ({ label: monthLabel(r.date), cash: r.closingCash.toNumber() }));
  return (
    <>
      {m.cashOutMonth !== null && <Notice tone="warn" title={`Cash runs out in month ${m.cashOutMonth} (${monthLabel(rows[m.cashOutMonth - 1].date)})`}>Under these assumptions you would need about {inr(m.fundingNeeded)} more capital to stay at or above your reserve.</Notice>}
      {m.cashOutMonth === null && m.monthsBelowReserve > 0 && <Notice tone="warn" title={`Cash is below your reserve in ${m.monthsBelowReserve} month${m.monthsBelowReserve > 1 ? "s" : ""}`}>The lowest point is {inr(m.minCash)} in {monthLabel(rows[m.minCashMonth - 1].date)}.</Notice>}

      <section aria-label="Headline results" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi label="Profit break-even (stays profitable)" value={when(m.profitBreakEvenMonth, rows)} sub={m.firstProfitableMonth && m.firstProfitableMonth !== m.profitBreakEvenMonth ? `First profitable month: ${m.firstProfitableMonth}` : undefined} />
        <Kpi label="Cash break-even (cash flow stays ≥ 0)" value={when(m.cashBreakEvenMonth, rows)} />
        <Kpi label="Payback of initial investment" value={Number(a.initialInvestment) > 0 ? when(m.paybackMonth, rows) : "Set an initial investment"} sub="Operating cash only; ignores financing" />
        <Kpi label="Lowest cash balance" value={inr(m.minCash)} sub={`Month ${m.minCashMonth} · ${monthLabel(rows[m.minCashMonth - 1].date)}`} tone={m.minCash.isNegative() ? "bad" : undefined} />
        <Kpi label="Extra capital to hold the reserve" value={inr(m.fundingNeeded)} sub={`Reserve ${inr(reserve)}`} tone={m.fundingNeeded.isPositive() ? "bad" : undefined} />
        <Kpi label={`Cash at month ${rows.length}`} value={inr(m.endingCash)} tone={m.endingCash.isNegative() ? "bad" : undefined} />
      </section>

      <div className="grid gap-4 xl:grid-cols-2"><RevenueChart data={revData} /><CashChart data={cashData} reserve={reserve} /></div>

      <section aria-label="Yearly summary" className="space-y-2">
        <h3 className="text-sm font-semibold">Year by year</h3>
        <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full text-sm"><thead className="text-left text-xs text-muted-foreground"><tr>{["Year", "Avg occupancy", "Revenue", "EBITDA", "Net profit", "Net cash flow", "Closing cash"].map((h, i) => <th key={h} scope="col" className={`px-3 py-2 font-medium ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody className="divide-y">{m.years.map((y) => <tr key={y.year}><th scope="row" className="px-3 py-2 text-left font-medium">Year {y.year}</th><td className="px-3 py-2 text-right tabular-nums">{y.avgOccupancyPct.toFixed(1)}%</td><td className="px-3 py-2 text-right tabular-nums">{inr(y.revenue)}</td><td className={`px-3 py-2 text-right tabular-nums ${neg(y.ebitda)}`}>{inr(y.ebitda)}</td><td className={`px-3 py-2 text-right tabular-nums ${neg(y.netProfit)}`}>{inr(y.netProfit)}</td><td className={`px-3 py-2 text-right tabular-nums ${neg(y.netCashFlow)}`}>{inr(y.netCashFlow)}</td><td className={`px-3 py-2 text-right tabular-nums ${neg(y.closingCash)}`}>{inr(y.closingCash)}</td></tr>)}</tbody></table></div>
      </section>

      <section aria-label="Sensitivity" className="space-y-2">
        <h3 className="text-sm font-semibold">What if occupancy or rates differ?</h3>
        <p className="text-xs text-muted-foreground">Lowest cash balance (and break-even month) when steady occupancy and ADR change by the percentages shown, everything else held.</p>
        <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full text-sm"><thead className="text-xs text-muted-foreground"><tr><th scope="col" className="px-3 py-2 text-left font-medium">Occupancy ↓ / ADR →</th>{[-10, 0, 10].map((p) => <th key={p} scope="col" className="px-3 py-2 text-right font-medium">{p > 0 ? "+" : ""}{p}%</th>)}</tr></thead>
          <tbody className="divide-y">{[-20, -10, 0, 10, 20].map((o) => <tr key={o}><th scope="row" className="px-3 py-2 text-left font-medium">{o > 0 ? "+" : ""}{o}%</th>{[-10, 0, 10].map((p) => { const c = grid.find((g) => g.occupancyDeltaPct === o && g.adrDeltaPct === p); return <td key={p} className={`px-3 py-2 text-right tabular-nums ${c && c.minCash.isNegative() ? "text-red-700" : ""} ${o === 0 && p === 0 ? "font-semibold" : ""}`}>{c ? inr(c.minCash) : "—"}<span className="block text-xs font-normal text-muted-foreground">{c?.profitBreakEvenMonth ? `profit from m${c.profitBreakEvenMonth}` : "no break-even"}</span></td>; })}</tr>)}</tbody></table></div>
      </section>

      <details className="rounded-lg border bg-card">
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Month-by-month table</summary>
        <div className="overflow-x-auto border-t"><table className="w-full text-sm"><thead className="text-xs text-muted-foreground"><tr>{["Month", "Occupancy", "Revenue", "Operating costs", "EBITDA", "Interest", "Net profit", "Loan principal", "Net cash flow", "Closing cash"].map((h, i) => <th key={h} scope="col" className={`whitespace-nowrap px-3 py-2 font-medium ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody className="divide-y">{rows.map((r) => <tr key={r.index}><th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-normal">{monthLabel(r.date)}</th><td className="px-3 py-1.5 text-right tabular-nums">{r.occupancyPct.toFixed(0)}%</td><td className="px-3 py-1.5 text-right tabular-nums">{inr(r.revenue)}</td><td className="px-3 py-1.5 text-right tabular-nums">{inr(r.revenue.minus(r.ebitda))}</td><td className={`px-3 py-1.5 text-right tabular-nums ${neg(r.ebitda)}`}>{inr(r.ebitda)}</td><td className="px-3 py-1.5 text-right tabular-nums">{inr(r.interest)}</td><td className={`px-3 py-1.5 text-right tabular-nums ${neg(r.netProfit)}`}>{inr(r.netProfit)}</td><td className="px-3 py-1.5 text-right tabular-nums">{inr(r.principal)}</td><td className={`px-3 py-1.5 text-right tabular-nums ${neg(r.netCashFlow)}`}>{inr(r.netCashFlow)}</td><td className={`px-3 py-1.5 text-right tabular-nums ${neg(r.closingCash)}`}>{inr(r.closingCash)}</td></tr>)}</tbody></table></div>
      </details>
    </>
  );
}
