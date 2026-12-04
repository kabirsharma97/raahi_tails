import { Prisma } from "@prisma/client";

/** Server → client props must be plain. Decimals become exact strings, Dates become ISO strings. */
export type Plain<T> =
  T extends Prisma.Decimal ? string
  : T extends Date ? string
  : T extends (infer U)[] ? Plain<U>[]
  : T extends object ? { [K in keyof T]: Plain<T[K]> }
  : T;

export function toPlain<T>(v: T): Plain<T> {
  if (v === null || v === undefined) return v as Plain<T>;
  if (Prisma.Decimal.isDecimal(v)) return (v as unknown as Prisma.Decimal).toFixed() as Plain<T>;
  if (v instanceof Date) return v.toISOString() as Plain<T>;
  if (Array.isArray(v)) return v.map(toPlain) as Plain<T>;
  if (typeof v === "object") return Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, toPlain(x)])) as Plain<T>;
  return v as Plain<T>;
}
