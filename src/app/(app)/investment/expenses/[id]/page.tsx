import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Notice } from "@/components/shared/notice";
import { Attachments } from "@/components/files/attachments";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time/format";
import { listAttachments } from "@/modules/files/service";
import { paymentAccounts } from "@/modules/ledger/service";
import { listTaxRates } from "@/modules/taxrates/service";
import { expenseFormDefaults } from "@/modules/investment/view";
import { ExpenseForm } from "../../_components/expense-form";

export const metadata: Metadata = { title: "Edit expense" };

export default async function EditExpense({ params }: PageProps<"/investment/expenses/[id]">) {
  const { id } = await params;
  const { auth, propertyId } = await pageContext("investment.view");
  const e = await db.setupExpense.findFirst({ where: { id, propertyId }, include: { asset: true } });
  if (!e) notFound();
  const [accounts, rates, files, history] = await Promise.all([
    paymentAccounts(propertyId), listTaxRates(propertyId), listAttachments(propertyId, "SetupExpense", id),
    db.auditLog.findMany({ where: { entityType: "SetupExpense", entityId: id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const manage = auth.can("investment.manage") && !e.voidedAt;
  return (
    <div className="space-y-8">
      {e.voidedAt && <Notice tone="warn" title="This expense was voided">It no longer counts. A reversing entry is in the ledger.</Notice>}
      {manage ? (
        <ExpenseForm expenseId={e.id} defaults={expenseFormDefaults(e, e.asset)}
          accounts={accounts.map((a) => ({ id: a.id, label: `${a.name} (${a.paymentKind})` }))}
          taxRates={rates.map((t) => ({ id: t.id, label: `${t.name} — ${t.ratePercent.toFixed()}%`, rate: t.ratePercent.toFixed(), treatment: t.treatment }))} />
      ) : <p className="text-sm text-muted-foreground">You can view this expense but not change it.</p>}
      <section><h2 className="mb-3 text-lg font-semibold">Bill / supporting documents</h2>
        <Attachments entityType="SetupExpense" entityId={e.id} canManage={manage} rows={files.map((f) => ({ id: f.id, fileName: f.fileName, docType: f.docType, sizeBytes: f.sizeBytes, createdAt: f.createdAt.toISOString() }))} /></section>
      <section><h2 className="mb-3 text-lg font-semibold">History</h2>
        <ul className="divide-y rounded-lg border bg-card text-sm">{history.map((h) => <li key={h.id} className="flex justify-between gap-3 px-3 py-2"><span>{h.action}{(h.meta as { reason?: string } | null)?.reason ? ` — ${(h.meta as { reason: string }).reason}` : ""}</span><span className="text-muted-foreground">{formatDateTime(h.createdAt)}</span></li>)}</ul></section>
    </div>
  );
}
