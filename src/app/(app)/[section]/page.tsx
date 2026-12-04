import { notFound } from "next/navigation";
import { Hammer, Lock } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { findNav } from "@/config/nav";
import { getCurrentProperty, requirePermission } from "@/lib/auth/dal";

/** Placeholder for sections not yet built. Real module folders added later take precedence over this route. */
export default async function SectionPlaceholder({ params }: PageProps<"/[section]">) {
  const { section } = await params;
  const item = findNav(`/${section}`);
  if (!item) notFound();
  const auth = await requirePermission(item.permission);
  const property = (await getCurrentProperty(auth.user.businessId))!;

  if (item.stages && !item.stages.includes(property.stage)) {
    return (
      <>
        <PageHeader title={item.label} />
        <EmptyState icon={Lock} title="Not active in the current phase" description={item.stages.includes("LIVE") ? "This module opens when the property is switched to Live in Settings." : "This module is only used during pre-opening setup."} />
      </>
    );
  }
  return (
    <>
      <PageHeader title={item.label} description={item.blurb} />
      <EmptyState icon={Hammer} title={`Planned for Milestone ${item.milestone}`} description="This section is intentionally empty until its milestone is approved and built." />
    </>
  );
}
