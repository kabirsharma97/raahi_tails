import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { pageContext } from "@/lib/context";
import { todayInKolkata } from "@/lib/time/format";
import { toYMD } from "@/domain/dates";
import { listTaxRates } from "@/modules/taxrates/service";
import { loadBooking } from "@/modules/bookings/service";
import { BookingForm, type BookingFormInitial } from "../../_components/booking-form";

export const metadata: Metadata = { title: "Edit booking" };

export default async function EditBooking({ params }: PageProps<"/bookings/[id]/edit">) {
  const { id } = await params;
  const { propertyId } = await pageContext("bookings.manage");
  const l = await loadBooking(propertyId, id);
  if (!l) notFound();
  const { booking: b } = l;
  if (b.status !== "CONFIRMED") redirect(`/bookings/${id}`);
  const rates = await listTaxRates(propertyId, true);
  const live = b.stays.filter((s) => s.active);
  const initial: BookingFormInitial = {
    guestName: b.guest.name, guestPhone: b.guest.phone ?? "", guestEmail: b.guest.email ?? "", nationality: b.guest.nationality ?? "", source: b.source, sourceNote: b.sourceNote ?? "",
    adults: String(b.adults), children: String(b.children), notes: b.notes ?? "", startDate: toYMD(b.startDate), endDate: toYMD(b.endDate),
    lines: Object.fromEntries(live.map((s) => [s.unitId, { rate: s.ratePerNight.toFixed(2), priceBasis: s.priceBasis, supply: s.supply, taxRateId: s.taxRateId ?? "" }])),
  };
  return (
    <BookingForm mode="edit" bookingId={id} today={todayInKolkata()} accounts={[]} initial={initial}
      taxRates={rates.map((t) => ({ id: t.id, label: `${t.name} — ${t.ratePercent.toFixed()}%`, rate: t.ratePercent.toFixed(), treatment: t.treatment }))} />
  );
}
