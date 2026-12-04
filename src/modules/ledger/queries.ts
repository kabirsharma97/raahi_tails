import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { dateOf } from "@/lib/parse";
import { todayInKolkata } from "@/lib/time/format";
import { ZERO, dec, type Dec } from "@/domain/money";
import { CODE } from "@/domain/ledger/chart";
import { manualJournal } from "@/domain/ledger/posting";
import { assertNotFuture, ensureChartOfAccounts, postTransaction, reverseTransaction } from "./service";
import { journalSchema, reasonSchema, type JournalInput, type ReasonInput } from "@/modules/expenses/schema";

export async function listAccounts(propertyId: string) {
  await ensureChartOfAccounts(propertyId);
  return db.account.findMany({ where: { propertyId, active: true }, orderBy: { code: "asc" } });
}

export async function listTransactions(propertyId: string, f: { from?: string; to?: string; source?: string; accountId?: string; q?: string } = {}) {
  return db.transaction.findMany({
    where: {
      propertyId,
      ...(f.source ? { source: f.source } : {}),
      ...(f.accountId ? { lines: { some: { accountId: f.accountId } } } : {}),
      ...(f.q ? { OR: [{ description: { contains: f.q, mode: "insensitive" as const } }, { reference: { contains: f.q, mode: "insensitive" as const } }] } : {}),
      date: { ...(f.from ? { gte: dateOf(f.from) } : {}), ...(f.to ? { lte: dateOf(f.to) } : {}) },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 300,
    include: { lines: { include: { account: { select: { code: true, name: true } } } }, reversedBy: { select: { id: true } } },
  });
}

/** Debit and credit totals per account up to (and including) a date. Normal-side balance is shown positive. */
export async function trialBalance(propertyId: string, asOf: string) {
  const [accounts, sums] = await Promise.all([
    listAccounts(propertyId),
    db.transactionLine.groupBy({ by: ["accountId"], where: { transaction: { propertyId, date: { lte: dateOf(asOf) } } }, _sum: { debit: true, credit: true } }),
  ]);
  const by = new Map(sums.map((s) => [s.accountId, s._sum]));
  const rows = accounts.map((a) => {
    const debit = dec(by.get(a.id)?.debit ?? 0), credit = dec(by.get(a.id)?.credit ?? 0);
    const debitNormal = a.type === "ASSET" || a.type === "EXPENSE";
    return { id: a.id, code: a.code, name: a.name, type: a.type, debit, credit, balance: debitNormal ? debit.minus(credit) : credit.minus(debit) };
  }).filter((r) => !r.debit.isZero() || !r.credit.isZero());
  const totalDebit = rows.reduce<Dec>((s, r) => s.plus(r.debit), ZERO), totalCredit = rows.reduce<Dec>((s, r) => s.plus(r.credit), ZERO);
  const by2 = (t: string) => rows.filter((r) => r.type === t).reduce<Dec>((s, r) => s.plus(r.balance), ZERO);
  return { rows, totalDebit, totalCredit, balanced: totalDebit.equals(totalCredit), income: by2("INCOME"), expense: by2("EXPENSE"), asset: by2("ASSET"), liability: by2("LIABILITY"), equity: by2("EQUITY") };
}

/** Accounts a person may not post to by hand because a sub-ledger (stock, guest advances) must stay in step. */
const CONTROLLED = new Set<string>([CODE.INVENTORY, CODE.GUEST_ADVANCES, CODE.RECEIVABLE]);

export async function postJournal(actor: { id: string }, propertyId: string, raw: JournalInput, ip?: string | null) {
  const i = journalSchema.parse(raw);
  assertNotFuture(i.date, todayInKolkata(), "A journal");
  const accounts = await db.account.findMany({ where: { propertyId, id: { in: i.lines.map((l) => l.accountId) }, active: true } });
  const by = new Map(accounts.map((a) => [a.id, a]));
  const lines = i.lines.map((l, n) => {
    const a = by.get(l.accountId);
    if (!a) throw new AppError(`Line ${n + 1}: account not found.`);
    if (CONTROLLED.has(a.code)) throw new AppError(`${a.name} is maintained by its own screen (stock / bookings) and can't be journalled by hand.`);
    const d = dec(l.debit || 0), c = dec(l.credit || 0);
    if ((d.isZero() && c.isZero()) || (!d.isZero() && !c.isZero())) throw new AppError(`Line ${n + 1}: enter either a debit or a credit.`);
    return { accountCode: a.code, debit: d, credit: c, memo: l.memo.trim() || undefined };
  });
  const dr = lines.reduce((t, l) => t.plus(l.debit), ZERO), cr = lines.reduce((t, l) => t.plus(l.credit), ZERO);
  if (!dr.equals(cr)) throw new AppError(`Unbalanced: debits ₹${dr.toFixed(2)} ≠ credits ₹${cr.toFixed(2)}. Both sides must be equal.`);
  const posted = manualJournal(lines);
  return db.$transaction(async (tx) => {
    const t = await postTransaction(tx, { propertyId, date: dateOf(i.date), description: i.description, source: "MANUAL_JOURNAL", createdById: actor.id, notes: i.reason, lines: posted });
    await audit(tx, { actorId: actor.id, propertyId, action: "CREATE", entityType: "Journal", entityId: t.id, after: { description: i.description, lines: posted.length }, meta: { reason: i.reason }, ip });
    return t;
  });
}

export async function reverseJournal(actor: { id: string }, propertyId: string, id: string, raw: ReasonInput, ip?: string | null) {
  const { reason } = reasonSchema.parse(raw);
  const t = await db.transaction.findFirst({ where: { id, propertyId, source: "MANUAL_JOURNAL" } });
  if (!t) throw new AppError("Only manual journals can be reversed here. Other entries are voided from the screen that created them.");
  await db.$transaction((tx) => reverseTransaction(tx, { transactionId: id, propertyId, actorId: actor.id, reason, ip }));
}
