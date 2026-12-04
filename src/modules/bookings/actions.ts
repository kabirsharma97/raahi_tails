"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import { isYMD } from "@/domain/dates";
import * as S from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/bookings", "layout"); revalidatePath("/accommodation"); revalidatePath("/"); };
const manage = () => actionContext("bookings.manage");

/** Free units for a date range, as plain values the booking form can price from. */
export async function availabilityAction(start: string, end: string, excludeBookingId?: string) {
  return run(async () => {
    const { propertyId } = await manage();
    if (!isYMD(start) || !isYMD(end)) throw new (await import("@/lib/errors")).AppError("Enter valid dates.");
    const units = await svc.availability(propertyId, start, end, excludeBookingId);
    return units.map((u) => ({
      id: u.id, code: u.code, typeName: u.type.name, kind: u.type.kind, baseRate: u.type.baseRate.toFixed(2), maxOccupancy: u.type.maxOccupancy, status: u.status,
      taxRateId: u.type.taxRateId ?? "", taxRateLabel: u.type.taxRate ? `${u.type.taxRate.name} (${u.type.taxRate.ratePercent.toFixed()}%)` : "No GST",
    }));
  });
}

export async function createBookingAction(v: S.BookingInput) { return run(async () => { const { user, propertyId, ip } = await manage(); const b = await svc.createBooking(user, propertyId, S.bookingSchema.parse(v), ip); refresh(); return { id: b.id }; }); }
export async function updateBookingAction(bid: string, v: S.BookingInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.updateBooking(user, propertyId, id.parse(bid), S.bookingSchema.parse(v), ip); refresh(); }); }
export async function checkInAction(bid: string) { return run(async () => { const { user, propertyId, ip } = await manage(); const r = await svc.checkIn(user, propertyId, id.parse(bid), ip); refresh(); return r; }); }
export async function checkOutAction(bid: string, v: S.CheckoutInput) { return run(async () => { const { user, propertyId, ip } = await manage(); const r = await svc.checkOut(user, propertyId, id.parse(bid), S.checkoutSchema.parse(v), ip); refresh(); return r; }); }
export async function cancelBookingAction(bid: string, v: S.CancelInput) { return run(async () => { const { user, propertyId, ip } = await manage(); const r = await svc.cancelBooking(user, propertyId, id.parse(bid), S.cancelSchema.parse(v), ip); refresh(); return r; }); }
export async function noShowAction(bid: string, v: S.CancelInput) { return run(async () => { const { user, propertyId, ip } = await manage(); const r = await svc.markNoShow(user, propertyId, id.parse(bid), S.cancelSchema.parse(v), ip); refresh(); return r; }); }
export async function recordPaymentAction(bid: string, v: S.PaymentInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.recordPayment(user, propertyId, id.parse(bid), S.paymentSchema.parse(v), ip); refresh(); }); }
export async function refundAction(bid: string, v: S.PaymentInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.refundPayment(user, propertyId, id.parse(bid), S.paymentSchema.parse(v), ip); refresh(); }); }
export async function voidPaymentAction(pid: string, v: { reason: string }) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.voidPayment(user, propertyId, id.parse(pid), S.voidPaymentSchema.parse(v), ip); refresh(); }); }
export async function setIdentityAction(gid: string, v: S.IdentityInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.setGuestIdentity(user, propertyId, id.parse(gid), S.identitySchema.parse(v), ip); refresh(); }); }
/** Returns the decrypted number to the caller only; requires the restricted guest_identity.view permission and is audited. */
export async function revealIdentityAction(gid: string) { return run(async () => { const { user, propertyId, ip } = await actionContext("guest_identity.view"); return svc.revealGuestIdentity(user, propertyId, id.parse(gid), ip); }); }
