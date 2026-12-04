"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { setupPasswordAction } from "@/modules/auth/actions";
import { setupPasswordSchema, type SetupPasswordInput } from "@/modules/auth/schema";

export function SetupPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const { register, handleSubmit, formState: { errors, isSubmitting }, setError } = useForm<SetupPasswordInput>({
    resolver: zodResolver(setupPasswordSchema),
    defaultValues: { token },
  });

  async function onSubmit(values: SetupPasswordInput) {
    const r = await setupPasswordAction(values);
    if (!r.ok) {
      setError("root", { message: r.message });
      toast.error(r.message);
      return;
    }
    toast.success("Password saved. Please sign in.");
    router.replace("/login");
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <input type="hidden" {...register("token")} />
      <Field id="password" label="New password" hint="At least 12 characters, with a letter and a number." error={errors.password?.message}>
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
      </Field>
      <Field id="confirm" label="Confirm password" error={errors.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" aria-invalid={!!errors.confirm} {...register("confirm")} />
      </Field>
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" aria-hidden />} Save password
      </Button>
    </form>
  );
}
