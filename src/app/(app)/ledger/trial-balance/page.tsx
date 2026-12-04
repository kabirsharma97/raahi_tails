import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { Notice } from "@/components/shared/notice";
import { buttonVariants } from "@/components/ui/button";
import { pageContext } from "@/lib/context";
import { isYMD } from "@/domain/dates";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import { trialBalance } from "@/modules/ledger/queries";

export const metadata: Metadata = { title: "Trial balance" };

export default async function TrialBalancePage({ searchParams }: PageProps<"/ledger/trial-balance">) {
  const { auth, propertyId } = await pageContext("ledger.view");
  const sp = await searchParams;
  const asOf = typeof sp.to === "string" && isYMD(sp.to) ? sp.to : todayInKolkata();
  const tb = await trialBalance(propertyId, asOf);
  const f = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 2 });
  return (
    <div className="space-y-4">
      <form action="/ledger/trial-balance" className="flex items-end gap-2">
        <label className="text-sm">As of <input type="date" name="to" defaultValue={asOf} className="ml-1 h-8 rounded-lg border border-input bg-transparent px-2 text-sm" /></label>
        <button className={buttonVariants({ variant: "outline", size: "sm" })}>Apply</button>
        {auth.can("export.data") && <a href={`/api/export/trial-balance?to=${asOf}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Export CSV</a>}
      </form>
      {tb.balanced ? <Notice>Debits equal credits ({f(tb.totalDebit)}). The books balance.</Notice> : <Notice tone="warn" title="Debits and credits differ">This should never happen. Do not rely on these figures; contact support with this page.</Notice>}
      <DataTable rows={tb.rows} rowKey={(r) => r.id} empty={<p className="text-sm text-muted-foreground">Nothing posted yet.</p>} columns={[
        { header: "Code", cell: (r) => r.code }, { header: "Account", cell: (r) => r.name }, { header: "Type", cell: (r) => r.type.toLowerCase() },
        { header: "Debits", align: "right", cell: (r) => f(r.debit) }, { header: "Credits", align: "right", cell: (r) => f(r.credit) }, { header: "Balance", align: "right", cell: (r) => f(r.balance) },
      ]} />
      <p className="text-xs text-muted-foreground">Balance is shown on each account&apos;s normal side (assets and expenses: debit minus credit; liabilities, equity and income: credit minus debit). Income so far {f(tb.income)} against expenses {f(tb.expense)} — a rough indicator only; proper profit reports arrive with Reports.</p>
    </div>
  );
}
