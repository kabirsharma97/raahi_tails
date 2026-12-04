"use client";

import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatINR } from "@/lib/time/format";

/** Colour roles from the validated reference palette (slots 1–4); swapped for dark mode in one place. */
const VARS = `
.viz-root{--surface:#fff;--grid:#e6e6e6;--axis:#666;--s1:#257de0;--s2:#f47230;--s3:#00b894;--s4:#f2a600;--ref:#8a8a8a}
:is(.dark) .viz-root{--surface:#191919;--grid:#2e2e2e;--axis:#9c9c9c;--s1:#338ced;--s2:#e76624;--s3:#00a888;--s4:#d28e05;--ref:#8a8a8a}
`;
const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];

export interface Point { label: string; [k: string]: number | string }
const compact = (n: number) => formatINR(n, { compact: true, decimals: 0 });

function Frame({ title, caption, children }: { title: string; caption?: string; children: React.ReactNode }) {
  return (
    <figure className="viz-root rounded-lg border bg-card p-3" aria-label={title}>
      <style>{VARS}</style>
      <figcaption className="mb-2"><p className="text-sm font-medium">{title}</p>{caption && <p className="text-xs text-muted-foreground">{caption}</p>}</figcaption>
      <div className="h-64">{children}</div>
    </figure>
  );
}

function LineChartBase({ data, lines, reserve, valueName = "value" }: { data: Point[]; lines: { key: string; name: string }[]; reserve?: number; valueName?: string }) {
  void valueName;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: "var(--axis)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--grid)" }} interval={5} />
        <YAxis tick={{ fill: "var(--axis)", fontSize: 11 }} tickLine={false} axisLine={false} width={64} tickFormatter={compact} />
        <Tooltip formatter={(v) => formatINR(Number(v), { decimals: 0 })} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
        {lines.length > 1 && <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />}
        <ReferenceLine y={0} stroke="var(--ref)" strokeWidth={1} />
        {reserve !== undefined && reserve > 0 && <ReferenceLine y={reserve} stroke="var(--ref)" strokeDasharray="4 4" label={{ value: "Reserve", position: "insideTopRight", fill: "var(--axis)", fontSize: 11 }} />}
        {lines.map((l, i) => <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={SERIES[i % SERIES.length]} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function RevenueChart({ data }: { data: Point[] }) {
  return <Frame title="Monthly revenue and EBITDA" caption="Estimates, excluding GST."><LineChartBase data={data} lines={[{ key: "revenue", name: "Revenue" }, { key: "ebitda", name: "EBITDA" }]} /></Frame>;
}
export function CashChart({ data, reserve }: { data: Point[]; reserve: number }) {
  return <Frame title="Closing cash balance" caption="Dashed line is your minimum cash reserve."><LineChartBase data={data} lines={[{ key: "cash", name: "Closing cash" }]} reserve={reserve} /></Frame>;
}
export function CompareChart({ data, names }: { data: Point[]; names: string[] }) {
  return <Frame title="Closing cash by scenario" caption="Estimates from each scenario’s own assumptions."><LineChartBase data={data} lines={names.map((n, i) => ({ key: `s${i}`, name: n }))} /></Frame>;
}
