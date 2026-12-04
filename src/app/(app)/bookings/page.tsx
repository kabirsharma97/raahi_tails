import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { pageContext } from "@/lib/context";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { toYMD } from "@/domain/dates";
import { listBookings } from "@/modules/bookings/service";
import { PAY_LABEL, PAY_TONE, STATUS_LABEL, STATUS_TONE } from "@/modules/bookings/view";

export const metadata: Metadata = { title: "Bookings" };

export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  const { auth, propertyId } = await pageContext("bookings.view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const today = todayInKolkata();
  const [rows, all] = await Promise.all([listBookings(propertyId, { q: q || undefined, status: status || undefined }), listBookings(propertyId, {})]);
  const arrivals = all.filter((b) => b.status === "CONFIRMED" && toYMD(b.startDate) === today);
  const departures = all.filter((b) => b.status === "CHECKED_IN" && toYMD(b.endDate) === today);
  const inHouse = all.filter((b) => b.status === "CHECKED_IN");
  const manage = auth.can("bookings.manage");
  const card = (label: string, list: typeof all) => <Card><CardHeader className="pb-1"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle></CardHeader><CardContent><span className="text-2xl font-semibold">{list.length}</span>{list.length > 0 && <p className="mt-1 truncate text-xs text-muted-foreground">{list.slice(0, 3).map((b) => b.guest.name).join(", ")}{list.length > 3 ? "…" : ""}</p>}</CardContent></Card>;

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-3" aria-label="Today">{card("Arrivals today", arrivals)}{card("Departures today", departures)}{card("In house now", inHouse)}</section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <form action="/bookings" className="flex flex-wrap items-end gap-2">
          <input name="q" defaultValue={q} placeholder="Search name, phone or booking no." aria-label="Search bookings" className="h-8 w-64 rounded-lg border border-input bg-transparent px-2 text-sm" />
          <select name="status" defaultValue={status} aria-label="Filter by status" className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"><option value="">All statuses</option>{Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>Filter</button>
        </form>
        {manage && <Link href="/bookings/new" className={buttonVariants()}><Plus aria-hidden /> New booking</Link>}
      </div>
      {all.length === 0 ? <EmptyState icon={CalendarCheck} title="No bookings yet" description="Add your rooms in Accommodation first, then create the first booking." action={manage && <Link href="/bookings/new" className={buttonVariants()}>New booking</Link>} /> : (
        <DataTable rows={rows} rowKey={(b) => b.id} empty={<p className="text-sm text-muted-foreground">No bookings match.</p>} columns={[
          { header: "Booking", cell: (b) => <Link href={`/bookings/${b.id}`} className="font-medium text-primary hover:underline">{b.code}</Link> },
          { header: "Guest", cell: (b) => <div><p>{b.guest.name}</p><p className="text-xs text-muted-foreground">{b.guest.phone ?? ""}</p></div> },
          { header: "Stay", cell: (b) => <div><p>{formatDate(b.startDate)} → {formatDate(b.endDate)}</p><p className="text-xs text-muted-foreground">{b.stays.map((s) => s.unit.code).join(", ") || "—"}</p></div> },
          { header: "Status", cell: (b) => <StatusBadge tone={STATUS_TONE[b.status]}>{STATUS_LABEL[b.status]}</StatusBadge> },
          { header: "Payment", cell: (b) => (b.status === "CANCELLED" || b.status === "NO_SHOW" ? "—" : <StatusBadge tone={PAY_TONE[b.folio.paymentStatus]}>{PAY_LABEL[b.folio.paymentStatus]}</StatusBadge>) },
          { header: "Total", align: "right", cell: (b) => formatINR(b.folio.amount, { decimals: 0 }) },
          { header: "Due", align: "right", cell: (b) => (b.folio.balanceDue.isZero() ? "—" : <span className="text-red-700">{formatINR(b.folio.balanceDue, { decimals: 0 })}</span>) },
        ]} />
      )}
    </div>
  );
}
