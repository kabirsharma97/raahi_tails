import "server-only";
import type { Prisma, PaymentMethod } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit/log";
import { AppError } from "@/lib/errors";
import { DEFAULT_CHART } from "@/domain/ledger/chart";
import { assertBalanced, reverseLines, type PostingLine } from "@/domain/ledger/posting";
import { toDb } from "@/domain/money";

type Tx = Prisma.TransactionClient;

/** Idempotent: creates any missing default accounts for the property. */
export async function ensureChartOfAccounts(propertyId: string, tx: Tx | typeof db = db) {
  await tx.account.createMany({
    data: DEFAULT_CHART.map((a) => ({ propertyId, code: a.code, name: a.name, type: a.type, paymentKind: a.paymentKind ?? null, isSystem: true })),
    skipDuplicates: true,
  });
}

export async function paymentAccounts(propertyId: string) {
  await ensureChartOfAccounts(propertyId);
  return db.account.findMany({ where: { propertyId, paymentKind: { not: null }, active: true }, orderBy: { code: "asc" } });
}

async function accountIds(tx: Tx, propertyId: string, codes: string[]) {
  const rows = await tx.account.findMany({ where: { propertyId, code: { in: [...new Set(codes)] } } });
  const map = new Map(rows.map((r) => [r.code, r.id]));
  for (const c of codes) if (!map.has(c)) throw new AppError(`Ledger account ${c} is missing.`);
  return map;
}

export interface PostInput {
  propertyId: string;
  date: Date;
  description: string;
  reference?: string | null;
  paymentMethod?: PaymentMethod | null;
  source: string;
  sourceId?: string | null;
  notes?: string | null;
  createdById: string;
  lines: PostingLine[];
  reversalOfId?: string | null;
}

/** Writes one balanced transaction. MUST run inside the caller's DB transaction (pass `tx`). */
export async function postTransaction(tx: Tx, i: PostInput) {
  assertBalanced(i.lines);
  const ids = await accountIds(tx, i.propertyId, i.lines.map((l) => l.accountCode));
  return tx.transaction.create({
    data: {
      propertyId: i.propertyId, date: i.date, description: i.description, reference: i.reference ?? null, paymentMethod: i.paymentMethod ?? null,
      source: i.source, sourceId: i.sourceId ?? null, notes: i.notes ?? null, createdById: i.createdById, reversalOfId: i.reversalOfId ?? null,
      lines: { create: i.lines.map((l) => ({ accountId: ids.get(l.accountCode)!, debit: toDb(l.debit), credit: toDb(l.credit), memo: l.memo ?? null })) },
    },
  });
}

/**
 * Reverses a posted transaction by writing an opposite entry; the original is never touched.
 * Each transaction can be reversed once (unique reversalOfId).
 */
export async function reverseTransaction(tx: Tx, args: { transactionId: string; propertyId: string; actorId: string; reason: string; date?: Date; ip?: string | null }) {
  const orig = await tx.transaction.findFirst({ where: { id: args.transactionId, propertyId: args.propertyId }, include: { lines: { include: { account: true } }, reversedBy: true } });
  if (!orig) throw new AppError("Transaction not found.");
  if (orig.reversalOfId) throw new AppError("A reversal entry cannot itself be reversed.");
  if (orig.reversedBy) throw new AppError("This transaction has already been reversed.");
  const lines = reverseLines(orig.lines.map((l) => ({ accountCode: l.account.code, debit: l.debit, credit: l.credit, memo: l.memo ?? undefined })));
  const rev = await postTransaction(tx, {
    propertyId: args.propertyId, date: args.date ?? orig.date, description: `Reversal: ${orig.description}`, reference: orig.reference, paymentMethod: orig.paymentMethod,
    source: "REVERSAL", sourceId: orig.id, notes: args.reason, createdById: args.actorId, lines, reversalOfId: orig.id,
  });
  await audit(tx, { actorId: args.actorId, propertyId: args.propertyId, action: "REVERSE", entityType: "Transaction", entityId: orig.id, after: { reversalId: rev.id, reason: args.reason }, ip: args.ip });
  return rev;
}

const KIND_TO_METHOD: Record<string, PaymentMethod> = { CASH: "CASH", BANK: "BANK_TRANSFER", UPI: "UPI" };

/** The cash/bank/UPI account chosen for a payment, with the matching payment method. */
export async function requirePaymentAccount(propertyId: string, id: string, client: Tx | typeof db = db) {
  await ensureChartOfAccounts(propertyId, client);
  const a = await client.account.findFirst({ where: { id, propertyId, active: true, paymentKind: { not: null } } });
  if (!a) throw new AppError("Choose a valid cash, bank or UPI account.");
  return { account: a, method: KIND_TO_METHOD[a.paymentKind!] };
}

/** Rejects dates after today (India time): the books record what has happened. */
export function assertNotFuture(ymd: string, today: string, what = "This entry") {
  if (ymd > today) throw new AppError(`${what} can't be dated in the future.`);
}
