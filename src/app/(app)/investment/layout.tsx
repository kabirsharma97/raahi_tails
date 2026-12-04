import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContext } from "@/lib/context";

export default async function InvestmentLayout({ children }: LayoutProps<"/investment">) {
  await pageContext("investment.view");
  return (
    <>
      <PageHeader title="Investment & Setup" description="Funding, setup budget versus actual spend, and the accounting treatment of each cost." />
      <SubNav items={[
        { href: "/investment", label: "Summary" }, { href: "/investment/funding", label: "Funding" }, { href: "/investment/budget", label: "Budget" },
        { href: "/investment/expenses", label: "Expenses" }, { href: "/investment/assets", label: "Assets" },
      ]} />
      {children}
    </>
  );
}
