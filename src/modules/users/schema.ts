import { z } from "zod";

export const roleSchema = z.enum(["OWNER", "PARTNER", "MANAGER", "STAFF"]);

export const inviteUserSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  role: roleSchema,
});
export type InviteUserInput = z.infer<typeof inviteUserSchema>;
