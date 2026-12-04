import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { getAuth, getCurrentProperty } from "@/lib/auth/dal";
import { can, type Permission } from "@/lib/rbac/permissions";
import { addDays, isYMD, toYMD } from "@/domain/dates";
import { toCsv, type Cell } from "@/domain/export/csv";
import { todayInKolkata } from "@/lib/time/format";
import { listTransactions, trialBalance } from "@/modules/ledger/queries";
import { listExpenses } from "@/modules/expenses/service";
import { gstReport } from "@/modules/gst/service";
import { attendanceReport, financialReport, operationalReport } from "@/modules/reports/service";

const NEEDS: Record<string, Permission> = { transactions: "ledger.view", "trial-balance": "ledger.view", expenses: "ledger.view", gst: "gst.view", operations: "reports.operational", pnl: "reports.financial", attendance: "staff.view" };
const m = (v: { toFixed: (n: number) => string } | string | number) => (typeof v === "object" ? v.toFixed(2) : String(v));

/** CSV exports. Need both the data's own view permission and export.data; every export is audit-logged. */
export async function GET(req: Request, ctx: RouteContext<"/api/export/[kind]">) {
  const { kind } = await ctx.params;
  const auth = await getAuth();
  if (!auth) return new NextResponse("Unauthorized", { status: 401 });
  const need = NEEDS[kind];
  if (!need || !can(auth.principal, need) || !can(auth.principal, "export.data")) return new NextResponse("Not found", { status: 404 });
  const property = await getCurrentProperty(auth.user.businessId);
  if (!property) return new NextResponse("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const to = q.get("to") && isYMD(q.get("to")!) ? q.get("to")! : todayInKolkata();
  const from = q.get("from") && isYMD(q.get("from")!) ? q.get("from")! : addDays(to, -29);

  let rows: Cell[][] = [];
  if (kind === "transactions") {
    const tx = await listTransactions(property.id, { from, to });
    rows = [["Date", "Description", "Source", "Reference", "Account code", "Account", "Debit", "Credit", "Memo", "Reversal of"], ...tx.flatMap((t) => t.lines.map((l): Cell[] => [toYMD(t.date), t.description, t.source, t.reference, l.account.code, l.account.name, m(l.debit), m(l.credit), l.memo, t.reversalOfId]))];
  } else if (kind === "trial-balance") {
    const tb = await trialBalance(property.id, to);
    rows = [["As of", to], ["Code", "Account", "Type", "Debit", "Credit", "Balance"], ...tb.rows.map((r): Cell[] => [r.code, r.name, r.type, m(r.debit), m(r.credit), m(r.balance)]), ["", "Total", "", m(tb.totalDebit), m(tb.totalCredit), ""]];
  } else if (kind === "expenses") {
    const ex = await listExpenses(property.id, { from, to });
    rows = [["Date", "Category", "Description", "Vendor", "Reference", "Taxable", "GST", "Total", "GST credit claimed", "Voided"], ...ex.map((e): Cell[] => [toYMD(e.date), e.category, e.description, e.vendor, e.reference, m(e.taxable), m(e.totalTax), m(e.gross), e.itcEligible ? "Yes" : "No", e.voidedAt ? "Yes" : ""])];
  } else if (kind === "operations") {
    const r = await operationalReport(property.id, from, to);
    rows = [["Room type", "Units", "Nights sold", "Nights available", "Occupancy %", "ADR", "RevPAR", "Room revenue before GST"], ...r.byType.map((t): Cell[] => [t.name, t.units, t.soldNights, t.availableNights, t.occupancyPct?.toString() ?? "", t.adr ? m(t.adr) : "", t.revPar ? m(t.revPar) : "", m(t.revenue)]), [], ["Café items sold", r.cafe.units], ["Café sales before GST", m(r.cafe.revenue)], ["Café ingredient cost", m(r.cafe.cost)]];
  } else if (kind === "pnl") {
    const r = await financialReport(property.id, from, to);
    const sec = (t: string, ls: { name: string; amount: { toFixed: (n: number) => string } }[]): Cell[][] => [[t], ...ls.map((l): Cell[] => ["", l.name, m(l.amount)])];
    rows = [["Profit & loss", `${from} to ${to}`], ...sec("Revenue", r.pnl.revenue), ["", "Total revenue", m(r.pnl.totalRevenue)], ...sec("Cost of sales", r.pnl.costOfSales), ["", "Gross profit", m(r.pnl.grossProfit)], ...sec("Operating costs", r.pnl.operating), ["", "Operating profit", m(r.pnl.operatingProfit)], ...sec("Pre-opening, finance, depreciation", r.pnl.other), ["", "Profit before income tax", m(r.pnl.netProfit)]];
  } else if (kind === "attendance") {
    const a = await attendanceReport(property.id, from, to);
    rows = [["Employee", "Present", "Half days", "Absent", "Leave", "Days worked"], ...a.map((x): Cell[] => [x.name, x.present, x.halfDay, x.absent, x.leave, x.daysWorked])];
  } else {
    const { rows: g, report, ledger } = await gstReport(property.id, from, to);
    rows = [
      ["GST summary (not a return; confirm figures with your accountant)", `${from} to ${to}`],
      ["Output tax", m(report.outputTax)], ["Input credit claimed", m(report.eligibleInputTax)], ["Input tax not claimed", m(report.ineligibleInputTax)],
      ["Net payable (+) / credit (−)", m(report.net.netPayable)],
      ["Matches ledger", ledger.outputMatches && ledger.inputMatches ? "Yes" : "NO — investigate"], [],
      ["Date", "Direction", "Source", "Reference", "Treatment", "Rate %", "Taxable", "CGST", "SGST", "IGST", "Total tax", "Credit claimed"],
      ...g.map((r): Cell[] => [r.date, r.direction === "OUTPUT" ? "Output" : "Input", r.source, r.ref, r.treatment, String(r.ratePercent), String(r.taxable), String(r.cgst), String(r.sgst), String(r.igst), String(r.totalTax), r.direction === "INPUT" ? (r.itcEligible ? "Yes" : "No") : ""]),
    ];
  }
  await audit(db, { actorId: auth.user.id, propertyId: property.id, action: "EXPORT", entityType: "Export", entityId: kind, meta: { from, to, rows: rows.length } });
  return new NextResponse(toCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="raahi-${kind}-${from}_${to}.csv"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
