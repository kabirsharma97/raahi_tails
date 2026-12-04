import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContext } from "@/lib/context";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { paymentAccounts } from "@/modules/ledger/service";
import { listEmployees, listSalaries } from "@/modules/staff/service";
import { SalaryForm, VoidSalaryButton } from "../_components/staff-forms";

export const metadata: Metadata = { title: "Salary" };

export default async function SalaryPage() {
  const { propertyId } = await pageContext("staff.salary");
  const [pay, emps, accounts] = await Promise.all([listSalaries(propertyId), listEmployees(propertyId, true), paymentAccounts(propertyId)]);
  return (
    <div className="space-y-8">
      <Card><CardHeader><CardTitle className="text-base">Record a salary payment</CardTitle></CardHeader><CardContent><SalaryForm today={todayInKolkata()} employees={emps.map((e) => ({ id: e.id, name: e.name }))} accounts={accounts.map((a) => ({ id: a.id, label: a.name }))} /></CardContent></Card>
      <DataTable rows={pay} rowKey={(p) => p.id} empty={<p className="text-sm text-muted-foreground">No salary payments yet.</p>} columns={[
        { header: "Paid on", cell: (p) => formatDate(p.date) }, { header: "Employee", cell: (p) => p.employee.name }, { header: "For month", cell: (p) => p.month },
        { header: "Amount", align: "right", cell: (p) => (p.voidedAt ? <StatusBadge tone="bad">Voided</StatusBadge> : formatINR(p.amount, { decimals: 2 })) },
        { header: "", cell: (p) => (p.voidedAt ? null : <VoidSalaryButton id={p.id} />) },
      ]} />
    </div>
  );
}
