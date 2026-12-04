import { cn } from "@/lib/utils";

export interface Column<T> { header: string; cell: (row: T) => React.ReactNode; className?: string; align?: "right" }

/** Server-rendered table; scrolls horizontally on small screens. */
export function DataTable<T>({ columns, rows, rowKey, empty }: { columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string; empty?: React.ReactNode }) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>{columns.map((c) => <th key={c.header} scope="col" className={cn("px-3 py-2 font-medium", c.align === "right" && "text-right", c.className)}>{c.header}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={rowKey(r)} className="hover:bg-muted/30">
              {columns.map((c) => <td key={c.header} className={cn("px-3 py-2 align-top", c.align === "right" && "text-right tabular-nums", c.className)}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
