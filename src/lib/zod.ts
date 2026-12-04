/**
 * Client-safe zod building blocks. Forms work with STRINGS (what inputs produce); services convert
 * with lib/parse.ts. Keeping schemas free of transforms keeps react-hook-form types simple and exact.
 */
import { z } from "zod";
import { isYMD } from "@/domain/dates";

const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const PCT = /^\d{1,3}(\.\d{1,3})?$/;
const INT = /^\d{1,9}$/;

export const moneyStr = z.string().trim().regex(MONEY, "Enter an amount in ₹, e.g. 25000 or 25000.50");
export const optMoneyStr = z.string().trim().refine((v) => v === "" || MONEY.test(v), "Enter an amount in ₹, e.g. 25000 or 25000.50");
export const pctStr = z.string().trim().refine((v) => PCT.test(v) && Number(v) <= 100, "Enter a percentage from 0 to 100");
export const optPctStr = z.string().trim().refine((v) => v === "" || (PCT.test(v) && Number(v) <= 100), "Enter a percentage from 0 to 100");
export const intStr = z.string().trim().regex(INT, "Enter a whole number");
export const optIntStr = z.string().trim().refine((v) => v === "" || INT.test(v), "Enter a whole number");
export const decStr = z.string().trim().refine((v) => v === "" || /^\d{1,6}(\.\d{1,2})?$/.test(v), "Enter a number");
export const dateStr = z.string().trim().refine(isYMD, "Enter a valid date");
export const optDateStr = z.string().trim().refine((v) => v === "" || isYMD(v), "Enter a valid date");
export const text = (max = 200) => z.string().trim().min(1, "Required").max(max, `At most ${max} characters`);
export const optText = (max = 2000) => z.string().trim().max(max, `At most ${max} characters`);
export const optEmail = z.string().trim().refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid email");
export const optUrl = z.string().trim().max(500).refine((v) => v === "" || /^https?:\/\//i.test(v), "Must start with http:// or https://");
export const optLat = z.string().trim().refine((v) => v === "" || (/^-?\d{1,2}(\.\d{1,6})?$/.test(v) && Math.abs(Number(v)) <= 90), "Latitude must be between -90 and 90");
export const optLng = z.string().trim().refine((v) => v === "" || (/^-?\d{1,3}(\.\d{1,6})?$/.test(v) && Math.abs(Number(v)) <= 180), "Longitude must be between -180 and 180");

export { z };
