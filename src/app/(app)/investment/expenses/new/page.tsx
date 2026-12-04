import type { Metadata } from "next";
import { pageContext } from "@/lib/context";
import { todayInKolkata } from "@/lib/time/format";
import { paymentAccounts } from "@/modules/ledger/service";
import { listTaxRates } from "@/modules/taxrates/service";
import { defaultAccountingClass, defaultUsefulLifeMonths } from "@/domain/investment/classification";
import { ExpenseForm } from "../../_components/expense-form";

export const metadata: Metadata = { title: "Record expense" };

export default async function NewExpense() {
  const { propertyId } = await pageContext("investment.manage");
  const [accounts, rates] = await Promise.all([paymentAccounts(propertyId), listTaxRates(propertyId, true)]);
  return (
    <ExpenseForm
      accounts={accounts.map((a) => ({ id: a.id, label: `${a.name} (${a.paymentKind})` }))}
      taxRates={rates.map((t) => ({ id: t.id, label: `${t.name} — ${t.ratePercent.toFixed()}%`, rate: t.ratePercent.toFixed(), treatment: t.treatment }))}
      defaults={{ date: todayInKolkata(), category: "FURNITURE", description: "", vendor: "", reference: "", notes: "", enteredAmount: "", priceBasis: "EXCLUSIVE", supply: "INTRA_STATE", taxRateId: "", itcEligible: false,
        accountingClass: defaultAccountingClass("FURNITURE"), paymentAccountId: "", usefulLifeMonths: String(defaultUsefulLifeMonths("FURNITURE")), inServiceDate: "", salvageValue: "" }}
    />
  );
}
