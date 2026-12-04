import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { Notice } from "@/components/shared/notice";
import { pageContext } from "@/lib/context";

export default async function ComplianceLayout({ children }: LayoutProps<"/compliance">) {
  await pageContext("compliance.view");
  return (
    <>
      <PageHeader title="Compliance & Documents" description="Licences, registrations, expiry reminders, inspections and recurring maintenance." />
      <SubNav items={[{ href: "/compliance", label: "Register" }, { href: "/compliance/schedules", label: "Recurring schedules" }]} />
      <div className="mb-4"><Notice title="A tracking tool, not legal advice">Which permits apply to you depends on your activity, location and current rules. Nothing here is presumed mandatory, and completing the checklist does not mean you are legally compliant. Confirm requirements with the relevant authorities.</Notice></div>
      {children}
    </>
  );
}
