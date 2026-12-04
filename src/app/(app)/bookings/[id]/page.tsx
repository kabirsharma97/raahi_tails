import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { DataTable } from "@/components/shared/data-table";
import { Notice } from "@/components/shared/notice";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { pageContext } from "@/lib/context";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { toYMD } from "@/domain/dates";
import { loadBooking } from "@/modules/bookings/service";
import { paymentAccounts } from "@/modules/ledger/service";
import { STATUS_LABEL, STATUS_TONE } from "@/modules/bookings/view";
import { CheckInButton, CheckOutPanel, ReleasePanel } from "../_components/lifecycle-panels";
import { PaymentForm, VoidPaymentButton } from "../_components/payment-forms";
import { IdentityPanel } from "../_components/identity-panel";

export const metadata: Metadata = { title: "Booking" };
const inr = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 2 });

function Stat({ label, value, tone }: { label: string; value: string; tone?: "bad" | "good" }) {
  return <div className="rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{label}</p><p className={`text-lg font-semibold tabular-nums ${tone === "bad" ? "text-red-700" : tone === "good" ? "text-emerald-700" : ""}`}>{value}</p></div>;
}

export default async function BookingPage({ params }: PageProps<"/bookings/[id]">) {
  const { id } = await params;
  const { auth, propertyId } = await pageContext("bookings.view");
  const l = await loadBooking(propertyId, id);
  if (!l) notFound();
  const { booking: b, folio, accountName } = l;
  const manage = auth.can("bookings.manage");
  const today = todayInKolkata();
  const accounts = manage ? (await paymentAccounts(propertyId)).map((a) => ({ id: a.id, label: a.name })) : [];
  const live = b.stays.filter((s) => s.active);
  const closed = b.status === "CANCELLED" || b.status === "NO_SHOW";
  const taxable = live.reduce((s, x) => s.plus(x.taxable), folio.amount.minus(folio.amount));
  const tax = live.reduce((s, x) => s.plus(x.totalTax), taxable.minus(taxable));

  return (
    <div className="space-y-6">
      <PageHeader title={`${b.code} · ${b.guest.name}`} description={`${formatDate(b.startDate)} → ${formatDate(b.endDate)} · ${b.adults} adult${b.adults > 1 ? "s" : ""}${b.children ? `, ${b.children} child${b.children > 1 ? "ren" : ""}` : ""} · ${b.source.replace("_", "-").toLowerCase()}`}
        actions={<StatusBadge tone={STATUS_TONE[b.status]}>{STATUS_LABEL[b.status]}</StatusBadge>} />

      {manage && (
        <section className="flex flex-wrap items-start gap-3" aria-label="Actions">
          {b.status === "CONFIRMED" && <><CheckInButton id={b.id} /><Link href={`/bookings/${b.id}/edit`} className={buttonVariants({ variant: "outline" })}>Edit booking</Link></>}
          {b.status === "CHECKED_IN" && <div className="w-full max-w-xl"><CheckOutPanel id={b.id} today={today} plannedEnd={toYMD(b.endDate)} /></div>}
          {b.status === "CONFIRMED" && <div className="flex w-full flex-wrap gap-3"><div className="w-full max-w-xl"><ReleasePanel id={b.id} kind="cancel" /></div><div className="w-full max-w-xl"><ReleasePanel id={b.id} kind="noshow" /></div></div>}
        </section>
      )}
      {b.status === "CONFIRMED" && toYMD(b.startDate) > today && <Notice>Check-in opens on the arrival date ({formatDate(b.startDate)}). Edit the booking if the guest is arriving early.</Notice>}
      {b.cancelReason && <Notice tone="warn" title={`${STATUS_LABEL[b.status]}`}>{b.cancelReason}</Notice>}

      <section aria-labelledby="folio" className="space-y-3">
        <h2 id="folio" className="text-lg font-semibold">Folio</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={folio.finalised ? (closed ? "Fee retained" : "Final invoice") : "Charges so far"} value={inr(folio.amount)} />
          <Stat label="Advance held for guest" value={inr(folio.advanceHeld)} />
          <Stat label="Balance due" value={inr(folio.balanceDue)} tone={folio.balanceDue.isZero() ? "good" : "bad"} />
          <Stat label="Refundable to guest" value={inr(folio.refundable)} />
        </div>
        {!closed && (
          <DataTable rows={live} rowKey={(s) => s.id} columns={[
            { header: "Unit", cell: (s) => <div><p className="font-medium">{s.unit.code}</p><p className="text-xs text-muted-foreground">{s.unit.type.name}</p></div> },
            { header: "Dates", cell: (s) => `${formatDate(s.startDate)} → ${formatDate(s.endDate)}` },
            { header: "Nights", align: "right", cell: (s) => s.nights },
            { header: "Rate / night", align: "right", cell: (s) => inr(s.ratePerNight) },
            { header: "GST", align: "right", cell: (s) => (s.totalTax.isZero() ? "—" : `${inr(s.totalTax)} (${s.ratePercent.toFixed()}%)`) },
            { header: "Amount", align: "right", cell: (s) => inr(s.gross) },
          ]} />
        )}
        {!closed && <p className="text-xs text-muted-foreground">Taxable value {inr(taxable)} + GST {inr(tax)}. {folio.finalised ? "Revenue and output GST were recognised at check-out." : "Revenue and GST are recognised at check-out; until then money received is held as an advance."}</p>}
      </section>

      <section aria-labelledby="pay" className="space-y-3">
        <h2 id="pay" className="text-lg font-semibold">Payments</h2>
        <DataTable rows={b.payments} rowKey={(p) => p.id} empty={<p className="text-sm text-muted-foreground">No payments recorded.</p>} columns={[
          { header: "Date", cell: (p) => formatDate(p.date) },
          { header: "Type", cell: (p) => <span className={p.voidedAt ? "line-through opacity-60" : ""}>{p.kind === "REFUND" ? "Refund" : p.appliedTo === "ADVANCE" ? "Advance" : "Payment"}{p.voidedAt ? " (voided)" : ""}</span> },
          { header: "Method", cell: (p) => `${p.method.replace("_", " ").toLowerCase()} · ${accountName(p.accountId)}` },
          { header: "Reference", cell: (p) => p.reference ?? "—" },
          { header: "Amount", align: "right", cell: (p) => <span className={p.voidedAt ? "line-through opacity-60" : p.kind === "REFUND" ? "text-red-700" : ""}>{p.kind === "REFUND" ? "−" : ""}{inr(p.amount)}</span> },
          ...(manage ? [{ header: "", cell: (p: (typeof b.payments)[number]) => (p.voidedAt ? null : <VoidPaymentButton id={p.id} />) }] : []),
        ]} />
        {manage && (
          <div className="grid gap-4 lg:grid-cols-2">
            {!closed && <Card><CardHeader><CardTitle className="text-base">Record a payment</CardTitle></CardHeader><CardContent><PaymentForm mode="receipt" bookingId={b.id} accounts={accounts} today={today} /></CardContent></Card>}
            {folio.refundable.greaterThan(0) && <Card><CardHeader><CardTitle className="text-base">Refund unused advance (up to {inr(folio.refundable)})</CardTitle></CardHeader><CardContent><PaymentForm mode="refund" bookingId={b.id} accounts={accounts} today={today} /></CardContent></Card>}
          </div>
        )}
      </section>

      <section aria-labelledby="guest" className="space-y-3">
        <h2 id="guest" className="text-lg font-semibold">Guest</h2>
        <Card><CardContent className="space-y-3 pt-4 text-sm">
          <p>{b.guest.name}{b.guest.phone ? ` · ${b.guest.phone}` : ""}{b.guest.email ? ` · ${b.guest.email}` : ""}{b.guest.nationality ? ` · ${b.guest.nationality}` : ""}</p>
          {b.notes && <p className="text-muted-foreground">Notes: {b.notes}</p>}
          <IdentityPanel guestId={b.guest.id} hasId={!!b.guest.idNumberEnc} idType={b.guest.idType ?? ""} last4={b.guest.idLast4 ?? ""} canManage={manage} canReveal={auth.can("guest_identity.view")} />
        </CardContent></Card>
      </section>
    </div>
  );
}
