import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContextAny } from "@/lib/context";

export default async function StaffLayout({ children }: LayoutProps<"/staff">) {
  const { auth } = await pageContextAny(["staff.view", "tasks.own"]);
  const v = auth.can("staff.view");
  return (
    <>
      <PageHeader title="Staff" description="Team, attendance, leave, tasks and salary payments." />
      <SubNav items={[...(v ? [{ href: "/staff", label: "Team" }, { href: "/staff/attendance", label: "Attendance" }, { href: "/staff/leave", label: "Leave" }] : []), { href: "/staff/tasks", label: "Tasks" }, ...(auth.can("staff.salary") ? [{ href: "/staff/salary", label: "Salary" }] : [])]} />
      {children}
    </>
  );
}
