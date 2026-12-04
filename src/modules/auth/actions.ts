"use server";

import { redirect } from "next/navigation";
import { run, requestContext } from "@/lib/actions";
import { AppError } from "@/lib/errors";
import { destroySession } from "@/lib/auth/session";
import { login, completePasswordSetup } from "./service";
import { loginLimit, rateLimit } from "@/lib/rate-limit";
import { loginSchema, setupPasswordSchema, type LoginInput, type SetupPasswordInput } from "./schema";

/** Same message whatever the reason, so it reveals nothing about accounts. */
function throttle(key: string, max: number) {
  const r = rateLimit(key, max, 10 * 60_000);
  if (!r.allowed) throw new AppError(`Too many attempts. Please wait about ${Math.ceil(r.retryAfterSec / 60)} minute(s) and try again.`);
}

export async function loginAction(values: LoginInput) {
  return run(async () => {
    const input = loginSchema.parse(values);
    const ctx = await requestContext();
    throttle(`login:ip:${ctx.ip ?? "?"}`, loginLimit());
    throttle(`login:acct:${input.email.trim().toLowerCase()}`, Math.max(10, Math.floor(loginLimit() / 3)));
    const r = await login(input.email, input.password, ctx);
    if (!r.ok) throw new AppError(r.message);
  });
}

export async function setupPasswordAction(values: SetupPasswordInput) {
  return run(async () => {
    const input = setupPasswordSchema.parse(values);
    const ctx = await requestContext();
    throttle(`setup:ip:${ctx.ip ?? "?"}`, loginLimit());
    const r = await completePasswordSetup(input.token, input.password, ctx.ip);
    if (!r.ok) throw new AppError(r.message);
  });
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
