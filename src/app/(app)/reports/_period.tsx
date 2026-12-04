import { buttonVariants } from "@/components/ui/button";

export function PeriodForm({ action, from, to, exportKind, canExport }: { action: string; from: string; to: string; exportKind: string; canExport: boolean }) {
  const inp = "ml-1 h-8 rounded-lg border border-input bg-transparent px-2 text-sm";
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="text-sm">From <input type="date" name="from" defaultValue={from} className={inp} /></label>
      <label className="text-sm">To <input type="date" name="to" defaultValue={to} className={inp} /></label>
      <button className={buttonVariants({ variant: "outline", size: "sm" })}>Apply</button>
      {canExport && <a href={`/api/export/${exportKind}?from=${from}&to=${to}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Export CSV</a>}
    </form>
  );
}
export const cell = (n: { toString: () => string } | null | undefined, suffix = "") => (n === null || n === undefined ? "—" : `${n.toString()}${suffix}`);
