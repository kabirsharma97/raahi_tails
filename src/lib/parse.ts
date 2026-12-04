/** Converts validated form strings into DB-ready values. "" → null for optional fields. */
export const opt = (s: string | undefined | null): string | null => (s === undefined || s === null || s.trim() === "" ? null : s.trim());
export const optInt = (s: string | undefined | null): number | null => { const v = opt(s); return v === null ? null : Number(v); };
export const int = (s: string): number => Number(s);
/** Decimal values go to Prisma as strings (exact). */
export const optDec = (s: string | undefined | null): string | null => opt(s);
export const dateOf = (s: string): Date => new Date(`${s}T00:00:00.000Z`);
export const optDate = (s: string | undefined | null): Date | null => { const v = opt(s); return v === null ? null : dateOf(v); };
