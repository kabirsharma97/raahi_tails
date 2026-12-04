import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContextAny } from "@/lib/context";

export default async function CafeLayout({ children }: LayoutProps<"/cafe">) {
  const { auth } = await pageContextAny(["cafe.view", "cafe.record_sales"]);
  return (
    <>
      <PageHeader title="Café & Restaurant" description="Ring up sales, cost your menu from its recipes, and see what sells and what earns." />
      <SubNav items={[{ href: "/cafe", label: "Sales" }, ...(auth.can("cafe.view") ? [{ href: "/cafe/menu", label: "Menu & recipes" }, { href: "/cafe/performance", label: "Performance" }] : [])]} />
      {children}
    </>
  );
}
