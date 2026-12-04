import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { Notice } from "@/components/shared/notice";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { toYMD } from "@/domain/dates";
import { formatINR, todayInKolkata } from "@/lib/time/format";
import { listAccounts } from "@/modules/ledger/queries";
import { JournalForm, ReverseJournalButton } from "../_components/ledger-forms";

export const metadata: Metadata = { title: "Manual journal" };

export default async function JournalPage() {
  const { propertyId } = await pageContext("ledger.manage");
  const [accounts, journals] = await Promise.all([listAccounts(propertyId), db.transaction.findMany({ where: { propertyId, source: "MANUAL_JOURNAL" }, orderBy: { createdAt: "desc" }, take: 50, include: { lines: { include: { account: true } }, reversedBy: { select: { id: true } } } })]);
  return (
    <div className="space-y-8">
      <Notice tone="warn" title="Use sparingly">A manual journal is for corrections the normal screens can&apos;t express (bank charges, opening balances). Stock, guest advances and guest receivables are kept by their own screens and can&apos;t be journalled by hand. Every journal needs a reason and is audit-logged.</Notice>
      <Card><CardHeader><CardTitle className="text-base">New journal</CardTitle></CardHeader><CardContent><JournalForm today={todayInKolkata()} accounts={accounts.map((a) => ({ id: a.id, label: `${a.code} ${a.name}` }))} /></CardContent></Card>
      <DataTable rows={journals} rowKey={(j) => j.id} empty={<p className="text-sm text-muted-foreground">No manual journals.</p>} columns={[
        { header: "Date", cell: (j) => toYMD(j.date) },
        { header: "Journal", cell: (j) => <div><p className="font-medium">{j.description}</p><p className="text-xs text-muted-foreground">{j.notes}</p></div> },
        { header: "Lines", cell: (j) => <ul className="text-xs">{j.lines.map((l) => <li key={l.id}>{l.account.code} {l.account.name}: {Number(l.debit) > 0 ? `Dr ${formatINR(l.debit, { decimals: 2 })}` : `Cr ${formatINR(l.credit, { decimals: 2 })}`}</li>)}</ul> },
        { header: "", cell: (j) => (j.reversedBy ? <StatusBadge tone="warn">Reversed</StatusBadge> : <ReverseJournalButton id={j.id} />) },
      ]} />
    </div>
  );
}
