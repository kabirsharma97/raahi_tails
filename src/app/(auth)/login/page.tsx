import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { getAuth } from "@/lib/auth/dal";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getAuth()) redirect("/");
  return (
    <AuthCard title="Sign in" description="Use the account the owner created for you.">
      <LoginForm />
    </AuthCard>
  );
}
