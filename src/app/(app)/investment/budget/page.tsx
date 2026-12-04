import type { Metadata } from "next";
import { Notice } from "@/components/shared/notice";
import { pageContext } from "@/lib/context";
import { SETUP_CATEGORIES } from "@/domain/investment/classification";
import { db } from "@/lib/db";
import { BudgetForm } from "../_components/budget-form";

export const metadata: Metadata = { title: "Setup budget" };

export default async function BudgetPage() {
  const { auth, propertyId } = await pageContext("investment.view");
  const lines = await db.setupBudgetLine.findMany({ where: { propertyId } });
  const rows = SETUP_CATEGORIES.map((c) => ({ category: c.value, label: c.label, planned: lines.find((l) => l.category === c.value)?.plannedAmount.toFixed(2) ?? "" }));
  return (
    <div className="space-y-4">
      <Notice>Budget lines are your own estimates. Include GST if you plan to pay it (actuals are compared as cash paid). Leave a line blank if you don’t plan to spend on it.</Notice>
      {auth.can("investment.manage") ? <BudgetForm rows={rows} /> : (
        <ul className="divide-y rounded-lg border bg-card">{rows.map((r) => <li key={r.category} className="flex justify-between p-3 text-sm"><span>{r.label}</span><span className="tabular-nums">{r.planned ? `₹${r.planned}` : "—"}</span></li>)}</ul>
      )}
    </div>
  );
}
