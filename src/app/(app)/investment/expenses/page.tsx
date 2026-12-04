import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Receipt } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/time/format";
import { CATEGORY_LABEL, CLASS_LABEL } from "@/domain/investment/classification";
import { VoidExpenseButton } from "../_components/row-actions";

export const metadata: Metadata = { title: "Setup expenses" };

export default async function ExpensesPage({ searchParams }: PageProps<"/investment/expenses">) {
  const { auth, propertyId } = await pageContext("investment.view");
  const sp = await searchParams;
  const showVoided = sp.voided === "1";
  const rows = await db.setupExpense.findMany({ where: { propertyId, ...(showVoided ? {} : { voidedAt: null }) }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 500 });
  const manage = auth.can("investment.manage");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={showVoided ? "/investment/expenses" : "/investment/expenses?voided=1"} className="text-sm text-primary underline-offset-4 hover:underline">{showVoided ? "Hide voided" : "Show voided"}</Link>
        {manage && <Link href="/investment/expenses/new" className={buttonVariants()}><Plus aria-hidden /> Record expense</Link>}
      </div>
      {rows.length === 0 ? <EmptyState icon={Receipt} title="No setup expenses recorded" description="Each expense is posted to the ledger with its accounting treatment and GST." action={manage && <Link href="/investment/expenses/new" className={buttonVariants()}>Record the first expense</Link>} /> : (
        <DataTable rows={rows} rowKey={(e) => e.id} columns={[
          { header: "Date", cell: (e) => formatDate(e.date) },
          { header: "Description", cell: (e) => <div className={e.voidedAt ? "line-through opacity-60" : ""}><p className="font-medium">{e.description}</p><p className="text-xs text-muted-foreground">{CATEGORY_LABEL[e.category]}{e.vendor ? ` · ${e.vendor}` : ""}</p></div> },
          { header: "Treatment", cell: (e) => e.voidedAt ? <StatusBadge tone="bad">Voided</StatusBadge> : <StatusBadge tone={e.accountingClass === "EXPENSE" ? "warn" : "info"}>{CLASS_LABEL[e.accountingClass]}</StatusBadge> },
          { header: "GST", align: "right", cell: (e) => (e.totalTax.isZero() ? "—" : formatINR(e.totalTax)) },
          { header: "Cash paid", align: "right", cell: (e) => formatINR(e.gross) },
          ...(manage ? [{ header: "", cell: (e: (typeof rows)[number]) => e.voidedAt ? null : (
            <div className="flex gap-1"><Link href={`/investment/expenses/${e.id}`} className={buttonVariants({ size: "xs", variant: "outline" })}>Edit</Link>
              <VoidExpenseButton id={e.id} /></div>) }] : []),
        ]} />
      )}
    </div>
  );
}
