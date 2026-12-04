"use client";

import { cloneElement, useCallback, useEffect, useId, useMemo, useState, useTransition, type ReactElement } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/shared/notice";
import { priceStay, nightsBetween } from "@/domain/booking/stay";
import { sum } from "@/domain/money";
import { formatINR } from "@/lib/time/format";
import { bookingSchema, type BookingInput } from "@/modules/bookings/schema";
import { availabilityAction, createBookingAction, updateBookingAction } from "@/modules/bookings/actions";

export interface TaxOpt { id: string; label: string; rate: string; treatment: "TAXABLE" | "EXEMPT" | "NIL_RATED" | "ZERO_RATED" | "NON_GST" }
export interface AccountOpt { id: string; label: string }
interface Avail { id: string; code: string; typeName: string; kind: string; baseRate: string; maxOccupancy: number; status: string; taxRateId: string; taxRateLabel: string }
interface Line { rate: string; priceBasis: "EXCLUSIVE" | "INCLUSIVE"; supply: "INTRA_STATE" | "INTER_STATE"; taxRateId: string }
export interface BookingFormInitial {
  guestName: string; guestPhone: string; guestEmail: string; nationality: string; source: BookingInput["source"]; sourceNote: string; adults: string; children: string; notes: string;
  startDate: string; endDate: string; lines: Record<string, Line>;
}

const sel = "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm";
/** Label linked by id (not by wrapping), so a dropdown's option text never leaks into its accessible name. */
function F({ label, children, hint }: { label: string; children: ReactElement<{ id?: string }>; hint?: string }) {
  const id = useId();
  return <div className="text-sm"><label htmlFor={id} className="mb-1 block font-medium">{label}</label>{cloneElement(children, { id })}{hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}</div>;
}

export function BookingForm({ mode, bookingId, taxRates, accounts, today, initial }: { mode: "create" | "edit"; bookingId?: string; taxRates: TaxOpt[]; accounts: AccountOpt[]; today: string; initial: BookingFormInitial }) {
  const router = useRouter();
  const [g, setG] = useState({ guestName: initial.guestName, guestPhone: initial.guestPhone, guestEmail: initial.guestEmail, nationality: initial.nationality, source: initial.source, sourceNote: initial.sourceNote, adults: initial.adults, children: initial.children, notes: initial.notes });
  const [start, setStart] = useState(initial.startDate);
  const [end, setEnd] = useState(initial.endDate);
  const [avail, setAvail] = useState<Avail[] | null>(null);
  const [lines, setLines] = useState<Record<string, Line>>(initial.lines);
  const [adv, setAdv] = useState({ amount: "", accountId: "", reference: "" });
  const [searching, startSearch] = useTransition();
  const [saving, startSave] = useTransition();
  const [errors, setErrors] = useState<string[]>([]);

  const search = useCallback((s: string, e: string) => startSearch(async () => {
    const r = await availabilityAction(s, e, bookingId);
    if (!r.ok) { toast.error(r.message); setAvail(null); return; }
    const list = r.data as Avail[];
    setAvail(list);
    setLines((cur) => Object.fromEntries(Object.entries(cur).filter(([id]) => list.some((u) => u.id === id)))); // drop units no longer free
  }), [bookingId]);

  useEffect(() => { if (mode === "edit" && initial.startDate && initial.endDate) search(initial.startDate, initial.endDate); }, [mode, initial.startDate, initial.endDate, search]);

  const toggle = (u: Avail) => setLines((cur) => {
    if (cur[u.id]) { const { [u.id]: _drop, ...rest } = cur; void _drop; return rest; }
    return { ...cur, [u.id]: { rate: u.baseRate, priceBasis: "EXCLUSIVE", supply: "INTRA_STATE", taxRateId: u.taxRateId } };
  });
  const setLine = (id: string, p: Partial<Line>) => setLines((cur) => ({ ...cur, [id]: { ...cur[id], ...p } }));

  const priced = useMemo(() => Object.entries(lines).map(([unitId, l]) => {
    const t = taxRates.find((x) => x.id === l.taxRateId);
    try { return { unitId, price: priceStay({ startDate: start, endDate: end, ratePerNight: l.rate || "0", priceBasis: l.priceBasis, supply: l.supply, ratePercent: t?.rate ?? 0, treatment: t?.treatment ?? "NON_GST" }) }; }
    catch { return { unitId, price: null }; }
  }), [lines, start, end, taxRates]);
  const total = sum(priced.flatMap((p) => (p.price ? [p.price.gross] : [])));
  const nights = (() => { try { return nightsBetween(start, end); } catch { return 0; } })();

  const submit = () => {
    const value: BookingInput = {
      ...g, stays: Object.entries(lines).map(([unitId, l]) => ({ unitId, startDate: start, endDate: end, ratePerNight: l.rate, priceBasis: l.priceBasis, supply: l.supply, taxRateId: l.taxRateId })),
      advanceAmount: mode === "create" ? adv.amount : "", advanceAccountId: adv.accountId, advanceDate: today, advanceReference: adv.reference,
    };
    const parsed = bookingSchema.safeParse(value);
    if (!parsed.success) { setErrors(parsed.error.issues.map((i) => `${i.path.join(" › ") || "Booking"}: ${i.message}`)); return; }
    setErrors([]);
    startSave(async () => {
      const r = mode === "edit" ? await updateBookingAction(bookingId!, parsed.data) : await createBookingAction(parsed.data);
      if (!r.ok) { toast.error(r.message); return; }
      toast.success(mode === "edit" ? "Booking updated" : "Booking created");
      router.push(`/bookings/${mode === "edit" ? bookingId : (r.data as { id: string }).id}`);
    });
  };

  const money = (d: Parameters<typeof formatINR>[0]) => formatINR(d, { decimals: 2 });
  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border bg-card p-4" aria-labelledby="s1">
        <h2 id="s1" className="font-semibold">1. Dates and units</h2>
        <div className="flex flex-wrap items-end gap-3">
          <F label="Check-in"><Input type="date" value={start} onChange={(e) => { setStart(e.target.value); setAvail(null); }} /></F>
          <F label="Check-out"><Input type="date" value={end} min={start} onChange={(e) => { setEnd(e.target.value); setAvail(null); }} /></F>
          <Button type="button" variant="outline" disabled={searching || !start || !end} onClick={() => search(start, end)}>{searching ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />} Check availability</Button>
          {nights > 0 && <p className="pb-1.5 text-sm text-muted-foreground">{nights} night{nights > 1 ? "s" : ""}</p>}
        </div>
        {avail && avail.length === 0 && <Notice tone="warn">No units are free for these nights. Try different dates or check the calendar.</Notice>}
        {avail && avail.length > 0 && (
          <ul className="divide-y rounded-lg border" aria-label="Available units">
            {avail.map((u) => {
              const l = lines[u.id]; const p = priced.find((x) => x.unitId === u.id)?.price;
              return (
                <li key={u.id} className="grid gap-2 p-3 lg:grid-cols-[1fr_auto] lg:items-start">
                  <div>
                    <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={!!l} onChange={() => toggle(u)} aria-label={`Select ${u.code}`} /> {u.code} <span className="font-normal text-muted-foreground">· {u.typeName} · up to {u.maxOccupancy} guests</span></label>
                    {l && (
                      <div className="mt-2 grid gap-2 sm:grid-cols-4">
                        <F label="Rate per night (₹)"><Input inputMode="decimal" aria-label={`Rate for ${u.code}`} value={l.rate} onChange={(e) => setLine(u.id, { rate: e.target.value })} /></F>
                        <F label="Rate includes GST?"><select className={sel} aria-label={`GST basis for ${u.code}`} value={l.priceBasis} onChange={(e) => setLine(u.id, { priceBasis: e.target.value as Line["priceBasis"] })}><option value="EXCLUSIVE">No — GST extra</option><option value="INCLUSIVE">Yes — included</option></select></F>
                        <F label="GST rate"><select className={sel} aria-label={`GST rate for ${u.code}`} value={l.taxRateId} onChange={(e) => setLine(u.id, { taxRateId: e.target.value })}><option value="">No GST</option>{taxRates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></F>
                        <F label="Supply"><select className={sel} aria-label={`Supply for ${u.code}`} value={l.supply} onChange={(e) => setLine(u.id, { supply: e.target.value as Line["supply"] })}><option value="INTRA_STATE">Same state</option><option value="INTER_STATE">Other state</option></select></F>
                      </div>
                    )}
                  </div>
                  {l && p && <div className="text-right text-sm tabular-nums"><p className="font-medium">{money(p.gross)}</p><p className="text-xs text-muted-foreground">{p.nights} × rate{p.totalTax.isZero() ? "" : ` + GST ${money(p.totalTax)}`}</p></div>}
                </li>
              );
            })}
          </ul>
        )}
        {priced.length > 0 && <p className="text-right text-sm">Total for the stay: <strong className="tabular-nums" data-testid="stay-total">{money(total)}</strong></p>}
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-4" aria-labelledby="s2">
        <h2 id="s2" className="font-semibold">2. Guest</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <F label="Guest name"><Input value={g.guestName} onChange={(e) => setG({ ...g, guestName: e.target.value })} /></F>
          <F label="Phone"><Input type="tel" value={g.guestPhone} onChange={(e) => setG({ ...g, guestPhone: e.target.value })} /></F>
          <F label="Email"><Input type="email" value={g.guestEmail} onChange={(e) => setG({ ...g, guestEmail: e.target.value })} /></F>
          <F label="Adults"><Input inputMode="numeric" value={g.adults} onChange={(e) => setG({ ...g, adults: e.target.value })} /></F>
          <F label="Children"><Input inputMode="numeric" value={g.children} onChange={(e) => setG({ ...g, children: e.target.value })} /></F>
          <F label="Nationality"><Input value={g.nationality} onChange={(e) => setG({ ...g, nationality: e.target.value })} /></F>
          <F label="Booking source"><select className={sel} value={g.source} onChange={(e) => setG({ ...g, source: e.target.value as BookingInput["source"] })}>{["DIRECT", "WALK_IN", "PHONE", "WHATSAPP", "OTA", "AGENT", "OTHER"].map((s) => <option key={s} value={s}>{s.replace("_", "-").toLowerCase().replace(/^./, (c) => c.toUpperCase())}</option>)}</select></F>
          <F label="Source detail" hint="e.g. which OTA or agent"><Input value={g.sourceNote} onChange={(e) => setG({ ...g, sourceNote: e.target.value })} /></F>
          <F label="Notes"><Input value={g.notes} onChange={(e) => setG({ ...g, notes: e.target.value })} /></F>
        </div>
      </section>

      {mode === "create" && (
        <section className="space-y-3 rounded-lg border bg-card p-4" aria-labelledby="s3">
          <h2 id="s3" className="font-semibold">3. Advance (optional)</h2>
          <p className="text-xs text-muted-foreground">An advance is money held for the guest, not income. It becomes revenue when they check out.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <F label="Advance received (₹)"><Input inputMode="decimal" value={adv.amount} onChange={(e) => setAdv({ ...adv, amount: e.target.value })} /></F>
            <F label="Received into"><select className={sel} value={adv.accountId} onChange={(e) => setAdv({ ...adv, accountId: e.target.value })}><option value="">Choose…</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></F>
            <F label="Reference"><Input value={adv.reference} onChange={(e) => setAdv({ ...adv, reference: e.target.value })} /></F>
          </div>
        </section>
      )}

      {errors.length > 0 && <Notice tone="warn" title="Please fix these">{<ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}</Notice>}
      <div className="flex gap-2"><Button disabled={saving} onClick={submit}>{saving && <Loader2 className="animate-spin" aria-hidden />} {mode === "edit" ? "Save changes" : "Create booking"}</Button></div>
    </div>
  );
}
