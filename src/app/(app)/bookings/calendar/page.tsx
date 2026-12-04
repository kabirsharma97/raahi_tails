import type { Metadata } from "next";
import Link from "next/link";
import { pageContext } from "@/lib/context";
import { todayInKolkata } from "@/lib/time/format";
import { addDays, isYMD, toYMD } from "@/domain/dates";
import { buttonVariants } from "@/components/ui/button";
import { calendar } from "@/modules/bookings/service";
import { MONTH_NAMES } from "@/modules/planning/fields";

export const metadata: Metadata = { title: "Booking calendar" };
const DAYS = 14;
const COLOR: Record<string, string> = { CONFIRMED: "bg-sky-200 text-sky-950", CHECKED_IN: "bg-emerald-200 text-emerald-950", CHECKED_OUT: "bg-stone-200 text-stone-800", BLOCK: "bg-amber-200 text-amber-950" };
const LABEL: Record<string, string> = { CONFIRMED: "Confirmed", CHECKED_IN: "Checked in", CHECKED_OUT: "Checked out", BLOCK: "Blocked" };

export default async function CalendarPage({ searchParams }: PageProps<"/bookings/calendar">) {
  const { propertyId } = await pageContext("bookings.view");
  const sp = await searchParams;
  const today = todayInKolkata();
  const from = typeof sp.from === "string" && isYMD(sp.from) ? sp.from : today;
  const { units, stays } = await calendar(propertyId, from, DAYS);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const cell = (unitId: string, day: string) => stays.find((s) => s.unitId === unitId && toYMD(s.startDate) <= day && toYMD(s.endDate) > day);
  const dayLabel = (d: string) => `${Number(d.slice(8))} ${MONTH_NAMES[Number(d.slice(5, 7)) - 1]}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/bookings/calendar?from=${addDays(from, -DAYS)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>← Earlier</Link>
        <Link href="/bookings/calendar" className={buttonVariants({ variant: "outline", size: "sm" })}>Today</Link>
        <Link href={`/bookings/calendar?from=${addDays(from, DAYS)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Later →</Link>
        <ul className="ml-auto flex flex-wrap gap-3 text-xs" aria-label="Legend">{Object.keys(LABEL).map((k) => <li key={k} className="flex items-center gap-1"><span className={`inline-block size-3 rounded ${COLOR[k]}`} aria-hidden /> {LABEL[k]}</li>)}</ul>
      </div>
      {units.length === 0 ? <p className="text-sm text-muted-foreground">Add units in Accommodation to see them here.</p> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full border-collapse text-xs">
            <thead><tr><th scope="col" className="sticky left-0 z-10 w-28 bg-card px-2 py-2 text-left font-medium">Unit</th>{days.map((d) => <th key={d} scope="col" className={`min-w-14 px-1 py-2 text-center font-medium ${d === today ? "bg-primary/10" : ""}`}>{dayLabel(d)}</th>)}</tr></thead>
            <tbody>{units.map((u) => (
              <tr key={u.id} className="border-t">
                <th scope="row" className="sticky left-0 z-10 bg-card px-2 py-2 text-left font-medium">{u.code}<span className="block text-[10px] font-normal text-muted-foreground">{u.type.name}</span></th>
                {days.map((d) => {
                  const s = cell(u.id, d);
                  if (!s) return <td key={d} className={`border-l ${d === today ? "bg-primary/5" : ""}`} />;
                  const k = s.kind === "BLOCK" ? "BLOCK" : s.booking!.status;
                  const first = toYMD(s.startDate) === d || d === from;
                  const text = s.kind === "BLOCK" ? s.blockReason : s.booking!.guest.name;
                  const body = first ? <span className="block truncate px-1 py-1.5 font-medium">{text}</span> : <span className="block py-1.5">&nbsp;</span>;
                  return <td key={d} title={`${text} (${LABEL[k]})`} className={`border-l p-0 ${COLOR[k]}`}>{s.booking ? <Link href={`/bookings/${s.booking.id}`} className="block hover:brightness-95">{body}<span className="sr-only">{s.booking.code} {LABEL[k]}</span></Link> : body}</td>;
                })}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">A stay ends on its check-out date, so that day appears free for the next guest.</p>
    </div>
  );
}
