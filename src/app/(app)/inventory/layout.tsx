import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContext } from "@/lib/context";

export default async function InventoryLayout({ children }: LayoutProps<"/inventory">) {
  await pageContext("inventory.view");
  return (
    <>
      <PageHeader title="Inventory" description="Stock on hand at weighted-average cost, purchases, wastage and stock counts." />
      <SubNav items={[{ href: "/inventory", label: "Stock" }, { href: "/inventory/purchases", label: "Purchases" }, { href: "/inventory/usage", label: "Usage & variance" }]} />
      {children}
    </>
  );
}
