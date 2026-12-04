import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContextAny } from "@/lib/context";

export default async function LedgerLayout({ children }: LayoutProps<"/ledger">) {
  const { auth } = await pageContextAny(["ledger.view", "ledger.record"]);
  const v = auth.can("ledger.view");
  return (
    <>
      <PageHeader title="Expenses & Transactions" description="Every rupee in and out, as a permanent double-entry record. Mistakes are fixed by reversal, never by editing." />
      <SubNav items={[
        ...(v ? [{ href: "/ledger", label: "Transactions" }, { href: "/ledger/trial-balance", label: "Trial balance" }] : []),
        { href: "/ledger/expenses", label: "Running costs" },
        ...(auth.can("gst.view") ? [{ href: "/ledger/gst", label: "GST" }] : []),
        ...(auth.can("ledger.manage") ? [{ href: "/ledger/journal", label: "Manual journal" }] : []),
      ]} />
      {children}
    </>
  );
}
