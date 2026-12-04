import { PageHeader } from "@/components/shared/page-header";
import { SubNav } from "@/components/shared/sub-nav";
import { pageContext } from "@/lib/context";

export default async function BookingsLayout({ children }: LayoutProps<"/bookings">) {
  const { auth } = await pageContext("bookings.view");
  return (
    <>
      <PageHeader title="Bookings" description="Reservations, calendar, payments and daily check-in / check-out." />
      <SubNav items={[{ href: "/bookings", label: "All bookings" }, { href: "/bookings/calendar", label: "Calendar" }, ...(auth.can("bookings.manage") ? [{ href: "/bookings/new", label: "New booking" }] : [])]} />
      {children}
    </>
  );
}
