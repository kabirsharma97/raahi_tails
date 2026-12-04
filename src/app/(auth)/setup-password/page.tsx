import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/layout/auth-card";
import { describeToken } from "@/modules/auth/service";
import { SetupPasswordForm } from "./setup-form";

export const metadata: Metadata = { title: "Set your password" };

export default async function SetupPasswordPage({ searchParams }: PageProps<"/setup-password">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const info = token ? await describeToken(token) : null;

  if (!info) {
    return (
      <AuthCard title="Link not valid" description="This setup link is invalid, already used, or has expired. Ask the owner to issue a new one." >
        <Link href="/login" className="text-sm text-primary underline underline-offset-4">Go to sign in</Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={info.kind === "INVITE" ? "Welcome — set your password" : "Reset your password"} description={`Account: ${info.email}`}>
      <SetupPasswordForm token={token} />
    </AuthCard>
  );
}
