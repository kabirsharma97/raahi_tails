import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContextAny } from "@/lib/context";

export default async function ReportsLayout({ children }: LayoutProps<"/reports">) {
  const { auth } = await pageContextAny(["reports.operational", "reports.financial"]);
  return (
    <>
      <PageHeader title="Reports" description="Occupancy and sales, and profit & loss. Figures come straight from your own records." />
      <SubNav items={[...(auth.can("reports.operational") ? [{ href: "/reports", label: "Operations" }] : []), ...(auth.can("reports.financial") ? [{ href: "/reports/financial", label: "Financial" }] : [])]} />
      {children}
    </>
  );
}
