import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/shared/notice";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { pageContext } from "@/lib/context";
import { formatDate, formatINR } from "@/lib/time/format";
import { loadInvestment } from "@/modules/investment/service";
import { CATEGORY_LABEL } from "@/domain/investment/classification";

export const metadata: Metadata = { title: "Fixed assets" };

export default async function AssetsPage() {
  const { auth, propertyId } = await pageContext("investment.view");
  const { assets, today } = await loadInvestment(propertyId, { seePersonal: false });
  return (
    <div className="space-y-4">
      <Notice title="Depreciation here is a straight-line estimate">Useful lives are your assumptions. Depreciation for tax purposes follows different rules; use your accountant’s schedule for filings. Figures are as of {formatDate(today)}.</Notice>
      <DataTable rows={assets} rowKey={(a) => a.id} empty={<p className="text-sm text-muted-foreground">Assets appear here when you record furniture, equipment or fit-out as “Asset: depreciated”.</p>}
        columns={[
          { header: "Asset", cell: (a) => <div><p className="font-medium">{a.name}</p><p className="text-xs text-muted-foreground">{CATEGORY_LABEL[a.category]}</p></div> },
          { header: "Cost", align: "right", cell: (a) => formatINR(a.cost) },
          { header: "Life", align: "right", cell: (a) => `${a.usefulLifeMonths} mo` },
          { header: "In service", cell: (a) => (a.inServiceDate ? formatDate(a.inServiceDate) : <StatusBadge tone="warn">Not set</StatusBadge>) },
          { header: "Per month", align: "right", cell: (a) => formatINR(a.monthly) },
          { header: "Accumulated", align: "right", cell: (a) => formatINR(a.accumulated) },
          { header: "Net book value", align: "right", cell: (a) => formatINR(a.netBook) },
          ...(auth.can("investment.manage") ? [{ header: "", cell: (a: (typeof assets)[number]) => <Link href={`/investment/assets/${a.id}`} className={buttonVariants({ size: "xs", variant: "outline" })}>Edit</Link> }] : []),
        ]} />
    </div>
  );
}
