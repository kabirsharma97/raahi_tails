import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContext } from "@/lib/context";

export default async function PlanningLayout({ children }: LayoutProps<"/planning">) {
  await pageContext("planning.view");
  return (
    <>
      <PageHeader title="Financial Planning" description="Scenario simulator and 36-month forecast. Everything here is an estimate built from your assumptions." />
      <SubNav items={[{ href: "/planning", label: "Scenarios" }, { href: "/planning/compare", label: "Compare" }]} />
      {children}
    </>
  );
}
