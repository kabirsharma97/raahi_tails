import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { pageContextAny } from "@/lib/context";
import { addDays, isYMD, toYMD } from "@/domain/dates";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import { listAccounts, listTransactions } from "@/modules/ledger/queries";

export const metadata: Metadata = { title: "Transactions" };
const SOURCES: Record<string, string> = { SETUP_EXPENSE: "Setup expense", FUNDING_RECEIPT: "Funding", GUEST_PAYMENT: "Guest payment", STAY_INVOICE: "Stay invoice", CAFE_SALE: "Café sale", OPERATING_EXPENSE: "Running cost", STOCK_PURCHASE: "Stock purchase", STOCK_WASTAGE: "Wastage", STOCK_COUNT: "Stock count", MANUAL_JOURNAL: "Manual journal", REVERSAL: "Reversal", CANCELLATION_FEE: "Cancellation fee" };

export default async function TransactionsPage({ searchParams }: PageProps<"/ledger">) {
  const { auth, propertyId } = await pageContextAny(["ledger.view", "ledger.record"]);
  if (!auth.can("ledger.view")) redirect("/ledger/expenses");
  const sp = await searchParams;
  const g = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const to = isYMD(g("to")) ? g("to") : todayInKolkata();
  const from = isYMD(g("from")) ? g("from") : addDays(to, -29);
  const [tx, accounts] = await Promise.all([listTransactions(propertyId, { from, to, source: g("source") || undefined, accountId: g("account") || undefined, q: g("q") || undefined }), listAccounts(propertyId)]);
  const exportHref = `/api/export/transactions?from=${from}&to=${to}`;
  const inp = "h-8 rounded-lg border border-input bg-transparent px-2 text-sm";
  return (
    <div className="space-y-4">
      <form action="/ledger" className="flex flex-wrap items-end gap-2">
        <label className="text-sm">From <input type="date" name="from" defaultValue={from} className={inp} /></label>
        <label className="text-sm">To <input type="date" name="to" defaultValue={to} className={inp} /></label>
        <select name="source" defaultValue={g("source")} aria-label="Type" className={inp}><option value="">All types</option>{Object.entries(SOURCES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select name="account" defaultValue={g("account")} aria-label="Account" className={inp}><option value="">All accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select>
        <input name="q" defaultValue={g("q")} placeholder="Search description / reference" aria-label="Search" className={`${inp} w-56`} />
        <button className={buttonVariants({ variant: "outline", size: "sm" })}>Filter</button>
        {auth.can("export.data") && <a href={exportHref} className={buttonVariants({ variant: "outline", size: "sm" })}>Export CSV</a>}
      </form>
      <DataTable rows={tx} rowKey={(t) => t.id} empty={<p className="text-sm text-muted-foreground">No entries in this period.</p>} columns={[
        { header: "Date", cell: (t) => toYMD(t.date) },
        { header: "Entry", cell: (t) => <div><p className="font-medium">{t.description}</p><p className="text-xs text-muted-foreground">{SOURCES[t.source] ?? t.source}{t.reference ? ` · ${t.reference}` : ""}{t.notes ? ` · ${t.notes}` : ""}</p>{t.reversedBy && <StatusBadge tone="warn">Reversed</StatusBadge>}</div> },
        { header: "Lines", cell: (t) => <ul className="space-y-0.5 text-xs">{t.lines.map((l) => <li key={l.id} className="flex justify-between gap-4"><span>{l.account.code} {l.account.name}</span><span className="tabular-nums">{Number(l.debit) > 0 ? `Dr ${formatINR(l.debit, { decimals: 2 })}` : `Cr ${formatINR(l.credit, { decimals: 2 })}`}</span></li>)}</ul> },
      ]} />
      <p className="text-xs text-muted-foreground">Showing up to 300 entries. Dr = debit, Cr = credit.</p>
    </div>
  );
}
