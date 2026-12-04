"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { updatePropertyAction } from "@/modules/settings/actions";
import { propertySettingsSchema, type PropertySettingsInput } from "@/modules/settings/schema";

export function PropertyForm({ defaults, readOnly }: { defaults: PropertySettingsInput; readOnly: boolean }) {
  const router = useRouter();
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty }, setError } = useForm<PropertySettingsInput>({
    resolver: zodResolver(propertySettingsSchema),
    defaultValues: defaults,
  });

  async function onSubmit(values: PropertySettingsInput) {
    const r = await updatePropertyAction(values);
    if (!r.ok) {
      for (const [k, msgs] of Object.entries(r.fieldErrors ?? {})) if (msgs?.[0]) setError(k as keyof PropertySettingsInput, { message: msgs[0] });
      toast.error(r.message);
      return;
    }
    toast.success("Property saved");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <Field id="name" label="Property name" error={errors.name?.message}>
        <Input id="name" disabled={readOnly} {...register("name")} />
      </Field>
      <Field id="district" label="District" error={errors.district?.message}>
        <Input id="district" disabled={readOnly} {...register("district")} />
      </Field>
      <div className="sm:col-span-2">
        <Field id="address" label="Address" error={errors.address?.message}>
          <Input id="address" disabled={readOnly} {...register("address")} />
        </Field>
      </div>
      <Field id="minCashReserve" label="Minimum cash reserve (₹)" hint="Runway alerts fire when projected cash falls below this." error={errors.minCashReserve?.message}>
        <Input id="minCashReserve" inputMode="decimal" disabled={readOnly} {...register("minCashReserve")} />
      </Field>
      {!readOnly && (
        <div className="sm:col-span-2">
          <Button type="submit" disabled={isSubmitting || !isDirty}>{isSubmitting && <Loader2 className="animate-spin" aria-hidden />} Save changes</Button>
        </div>
      )}
    </form>
  );
}
