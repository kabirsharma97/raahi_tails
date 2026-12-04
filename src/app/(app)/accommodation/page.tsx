import type { Metadata } from "next";
import { BedDouble } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge, type Tone } from "@/components/shared/status-badge";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { formatDate, formatINR, todayInKolkata } from "@/lib/time/format";
import { dateOf } from "@/lib/parse";
import { listBlocks, listUnitTypes, listUnits } from "@/modules/accommodation/service";
import { listTaxRates } from "@/modules/taxrates/service";
import { BlockForm, UnitForm, UnitTypeForm } from "./_components/unit-forms";
import { DeactivateUnitButton, RemoveBlockButton, STATUS_LABEL, StatusSelect } from "./_components/unit-row";

export const metadata: Metadata = { title: "Accommodation" };
const KIND = { ROOM: "Private room", APARTMENT: "Apartment", DORM_BED: "Dorm bed" } as const;
const tone: Record<string, Tone> = { AVAILABLE: "good", OCCUPIED: "info", CLEANING: "warn", MAINTENANCE: "warn", OUT_OF_SERVICE: "bad" };

export default async function AccommodationPage() {
  const { auth, propertyId } = await pageContext("accommodation.view");
  const manage = auth.can("accommodation.manage");
  const today = todayInKolkata();
  const [types, units, blocks, rates, tonight] = await Promise.all([
    listUnitTypes(propertyId), listUnits(propertyId), listBlocks(propertyId, today), listTaxRates(propertyId, true),
    db.stay.findMany({ where: { propertyId, active: true, startDate: { lte: dateOf(today) }, endDate: { gt: dateOf(today) } }, include: { booking: { select: { code: true, status: true, guest: { select: { name: true } } } } } }),
  ]);
  const taxRates = rates.map((t) => ({ id: t.id, label: `${t.name} — ${t.ratePercent.toFixed()}%` }));
  const occ = (unitId: string) => tonight.find((s) => s.unitId === unitId);
  const counts = { total: units.length, inHouse: new Set(tonight.filter((s) => s.kind === "BOOKING" && s.booking?.status === "CHECKED_IN").map((s) => s.unitId)).size, cleaning: units.filter((u) => u.status === "CLEANING").length };

  return (
    <>
      <PageHeader title="Accommodation" description="Rooms, apartments and dorm beds. Availability and double-booking protection are driven by each unit’s stays." />
      <div className="space-y-8">
        <section className="grid gap-4 sm:grid-cols-3" aria-label="Today">
          {[["Units", counts.total], ["In house tonight", counts.inHouse], ["Needs cleaning", counts.cleaning]].map(([l, n]) => <Card key={l}><CardHeader className="pb-1"><CardTitle className="text-sm font-medium text-muted-foreground">{l}</CardTitle></CardHeader><CardContent><span className="text-2xl font-semibold">{n}</span></CardContent></Card>)}
        </section>

        <section aria-labelledby="units" className="space-y-3">
          <h2 id="units" className="text-lg font-semibold">Units</h2>
          {units.length === 0 ? <EmptyState icon={BedDouble} title="No units yet" description={manage ? "Create a unit type below, then add your rooms or beds." : "The owner or manager adds rooms and beds here."} /> : (
            <DataTable rows={units} rowKey={(u) => u.id} columns={[
              { header: "Unit", cell: (u) => <div><p className="font-medium">{u.code}</p><p className="text-xs text-muted-foreground">{u.type.name}{u.floor ? ` · floor ${u.floor}` : ""}</p></div> },
              { header: "Tonight", cell: (u) => { const s = occ(u.id); return s ? (s.kind === "BLOCK" ? <StatusBadge tone="bad">Blocked: {s.blockReason}</StatusBadge> : <span className="text-sm">{s.booking?.guest.name} <span className="text-xs text-muted-foreground">({s.booking?.code})</span></span>) : <span className="text-sm text-muted-foreground">Free</span>; } },
              { header: "Housekeeping status", cell: (u) => (auth.can("accommodation.update_status") ? <StatusSelect id={u.id} code={u.code} status={u.status} /> : <StatusBadge tone={tone[u.status]}>{STATUS_LABEL[u.status]}</StatusBadge>) },
              { header: "Standard rate", align: "right", cell: (u) => formatINR(u.type.baseRate, { decimals: 0 }) },
              ...(manage ? [{ header: "", cell: (u: (typeof units)[number]) => <DeactivateUnitButton id={u.id} code={u.code} /> }] : []),
            ]} />
          )}
        </section>

        <section aria-labelledby="types" className="space-y-3">
          <h2 id="types" className="text-lg font-semibold">Unit types and rates</h2>
          <DataTable rows={types} rowKey={(t) => t.id} empty={<p className="text-sm text-muted-foreground">No unit types yet.</p>} columns={[
            { header: "Type", cell: (t) => <div><p className="font-medium">{t.name}</p><p className="text-xs text-muted-foreground">{KIND[t.kind]} · up to {t.maxOccupancy} guests</p></div> },
            { header: "Standard rate", align: "right", cell: (t) => `${formatINR(t.baseRate, { decimals: 0 })} / night` },
            { header: "Default GST", cell: (t) => (t.taxRate ? `${t.taxRate.name} (${t.taxRate.ratePercent.toFixed()}%)` : "None") },
            { header: "Units", align: "right", cell: (t) => t._count.units },
          ]} />
        </section>

        <section aria-labelledby="blocks" className="space-y-3">
          <h2 id="blocks" className="text-lg font-semibold">Out-of-service dates</h2>
          <DataTable rows={blocks} rowKey={(b) => b.id} empty={<p className="text-sm text-muted-foreground">No upcoming blocks.</p>} columns={[
            { header: "Unit", cell: (b) => b.unit.code }, { header: "From", cell: (b) => formatDate(b.startDate) }, { header: "Available again", cell: (b) => formatDate(b.endDate) }, { header: "Reason", cell: (b) => b.blockReason },
            ...(manage ? [{ header: "", cell: (b: (typeof blocks)[number]) => <RemoveBlockButton id={b.id} /> }] : []),
          ]} />
        </section>

        {manage && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><CardHeader><CardTitle className="text-base">Add a unit type</CardTitle></CardHeader><CardContent><UnitTypeForm taxRates={taxRates} /></CardContent></Card>
            <div className="space-y-6">
              <Card><CardHeader><CardTitle className="text-base">Add a unit</CardTitle></CardHeader><CardContent><UnitForm types={types.map((t) => ({ id: t.id, name: t.name }))} /></CardContent></Card>
              {units.length > 0 && <Card><CardHeader><CardTitle className="text-base">Block dates</CardTitle></CardHeader><CardContent><BlockForm units={units.map((u) => ({ id: u.id, code: u.code }))} today={today} /></CardContent></Card>}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
