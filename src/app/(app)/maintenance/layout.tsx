import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContextAny } from "@/lib/context";

export default async function MaintenanceLayout({ children }: LayoutProps<"/maintenance">) {
  await pageContextAny(["maintenance.view", "maintenance.update_assigned"]);
  return (
    <>
      <PageHeader title="Maintenance & Safety" description="Repairs, incidents and seasonal safety checklists." />
      <SubNav items={[{ href: "/maintenance", label: "Repairs" }, { href: "/maintenance/incidents", label: "Incidents" }, { href: "/maintenance/safety", label: "Seasonal safety" }]} />
      {children}
    </>
  );
}
