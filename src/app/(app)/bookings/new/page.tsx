import type { Metadata } from "next";
import { pageContext } from "@/lib/context";
import { todayInKolkata } from "@/lib/time/format";
import { addDays } from "@/domain/dates";
import { paymentAccounts } from "@/modules/ledger/service";
import { listTaxRates } from "@/modules/taxrates/service";
import { BookingForm } from "../_components/booking-form";

export const metadata: Metadata = { title: "New booking" };

export default async function NewBooking() {
  const { propertyId } = await pageContext("bookings.manage");
  const today = todayInKolkata();
  const [rates, accounts] = await Promise.all([listTaxRates(propertyId, true), paymentAccounts(propertyId)]);
  return (
    <BookingForm mode="create" today={today}
      taxRates={rates.map((t) => ({ id: t.id, label: `${t.name} — ${t.ratePercent.toFixed()}%`, rate: t.ratePercent.toFixed(), treatment: t.treatment }))}
      accounts={accounts.map((a) => ({ id: a.id, label: a.name }))}
      initial={{ guestName: "", guestPhone: "", guestEmail: "", nationality: "", source: "DIRECT", sourceNote: "", adults: "2", children: "0", notes: "", startDate: today, endDate: addDays(today, 1), lines: {} }} />
  );
}
