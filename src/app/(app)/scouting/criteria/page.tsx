import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContext } from "@/lib/context";
import { listCriteria } from "@/modules/scouting/service";
import { CriteriaForm } from "../_components/criteria-form";

export const metadata: Metadata = { title: "Scorecard weights" };

export default async function CriteriaPage() {
  const { auth, propertyId } = await pageContext("scouting.view");
  const criteria = await listCriteria(propertyId);
  return (
    <>
      <PageHeader title="Property Scouting" description="Configure how much each factor matters to you." />
      <SubNav items={[{ href: "/scouting", label: "Candidates" }, { href: "/scouting/criteria", label: "Scorecard weights" }]} />
      <CriteriaForm readOnly={!auth.can("scouting.manage")} rows={criteria.map((k) => ({ id: k.id, label: k.label, weight: k.weight.toFixed(), active: k.active, description: k.description }))} />
    </>
  );
}
