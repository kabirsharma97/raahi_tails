import { z, text, optText, dateStr } from "@/lib/zod";

export const ticketSchema = z.object({ title: text(160), details: optText(1000), unitId: z.string(), priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]), assigneeId: z.string() });
export type TicketInput = z.infer<typeof ticketSchema>;
export const ticketUpdateSchema = z.object({ status: z.enum(["OPEN", "IN_PROGRESS", "DONE"]), resolution: optText(500) });
export type TicketUpdateInput = z.infer<typeof ticketUpdateSchema>;
export const incidentSchema = z.object({ date: dateStr, kind: text(60), severity: z.enum(["MINOR", "MODERATE", "SERIOUS"]), description: text(1000), actionTaken: optText(1000) });
export type IncidentInput = z.infer<typeof incidentSchema>;
export const safetySchema = z.object({ season: z.enum(["PRE_SEASON", "MONSOON", "WINTER"]), year: z.number().int().min(2000).max(2100), itemKey: z.string().min(1), done: z.boolean(), note: optText(300) });
export type SafetyInput = z.infer<typeof safetySchema>;
