"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useForm, type DefaultValues, type FieldValues, type Path, type UseFormSetValue } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { ZodType } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";

export type FieldDef = {
  name: string;
  label: string;
  type?: "text" | "textarea" | "money" | "int" | "pct" | "decimal" | "date" | "select" | "checkbox" | "url" | "email" | "tel";
  options?: { value: string; label: string }[];
  hint?: string;
  placeholder?: string;
  /** Grid columns on wide screens (1–3). */
  span?: 1 | 2 | 3;
  disabled?: boolean;
  /** Hide the field unless this returns true for the current form values. */
  showIf?: (values: Record<string, unknown>) => boolean;
};
export type Section = { title?: string; description?: string; fields: FieldDef[] };

const selectCls = "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50";
const SPAN = { 1: "", 2: "sm:col-span-2", 3: "sm:col-span-2 lg:col-span-3" } as const;

/**
 * Generic validated form: zod schema + field config + a server action. Works on strings; the action
 * validates again on the server (never trust the client) and returns field errors.
 */
export function EntityForm<T extends FieldValues>({
  schema, sections, defaults, onSubmit, submitLabel = "Save", successMessage = "Saved", resetOnSuccess, onSuccess, onCancel, readOnly, onFieldChange, preview,
}: {
  schema: ZodType<T>;
  sections: Section[];
  defaults: DefaultValues<T>;
  onSubmit: (values: T) => Promise<ActionResult<unknown>>;
  submitLabel?: string;
  successMessage?: string;
  resetOnSuccess?: boolean;
  onSuccess?: (data: unknown) => void;
  onCancel?: () => void;
  readOnly?: boolean;
  /** Runs when a field changes (e.g. to set defaults derived from another field). */
  onFieldChange?: (name: string | undefined, values: T, setValue: UseFormSetValue<T>) => void;
  /** Rendered under the fields with the live values (e.g. a GST preview). */
  preview?: (values: T) => React.ReactNode;
}) {
  const router = useRouter();
  const form = useForm<T>({ resolver: zodResolver(schema as never) as never, defaultValues: defaults });
  const { register, handleSubmit, setError, reset, watch, setValue, formState: { errors, isSubmitting } } = form;
  const live = watch();

  useEffect(() => {
    if (!onFieldChange) return;
    const sub = watch((v, { name }) => onFieldChange(name, v as T, setValue));
    return () => sub.unsubscribe();
  }, [watch, setValue, onFieldChange]);

  async function submit(values: T) {
    const r = await onSubmit(values);
    if (!r.ok) {
      for (const [k, m] of Object.entries(r.fieldErrors ?? {})) if (m?.[0]) setError(k as Path<T>, { message: m[0] });
      setError("root", { message: r.message });
      toast.error(r.message);
      return;
    }
    toast.success(successMessage);
    if (resetOnSuccess) reset(defaults);
    else reset(values);
    router.refresh();
    onSuccess?.(r.data);
  }

  const err = (name: string) => (errors as Record<string, { message?: string } | undefined>)[name]?.message;

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-6" noValidate>
      {sections.map((s, i) => (
        <fieldset key={i} className="space-y-3" disabled={readOnly}>
          {s.title && <legend className="text-sm font-semibold">{s.title}</legend>}
          {s.description && <p className="-mt-1 text-xs text-muted-foreground">{s.description}</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {s.fields.filter((f) => !f.showIf || f.showIf(live as Record<string, unknown>)).map((f) => {
              const id = `f-${f.name}`;
              const name = f.name as Path<T>;
              const common = { id, "aria-invalid": !!err(f.name), "aria-describedby": err(f.name) ? `${id}-error` : undefined } as const;
              let control: React.ReactNode;
              switch (f.type) {
                case "textarea":
                  control = <textarea rows={3} className={cn(selectCls, "h-auto py-1.5")} placeholder={f.placeholder} disabled={f.disabled} {...common} {...register(name)} />;
                  break;
                case "select":
                  control = (
                    <select className={selectCls} disabled={f.disabled} {...common} {...register(name)}>
                      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  );
                  break;
                case "checkbox":
                  control = <input type="checkbox" className="size-4 accent-primary" disabled={f.disabled} {...common} {...register(name)} />;
                  break;
                case "money":
                  control = (
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>₹</span>
                      <Input className="pl-6" inputMode="decimal" placeholder={f.placeholder} disabled={f.disabled} {...common} {...register(name)} />
                    </div>
                  );
                  break;
                case "int": case "decimal": case "pct":
                  control = <Input inputMode="decimal" placeholder={f.placeholder ?? (f.type === "pct" ? "%" : undefined)} disabled={f.disabled} {...common} {...register(name)} />;
                  break;
                case "date":
                  control = <Input type="date" disabled={f.disabled} {...common} {...register(name)} />;
                  break;
                default:
                  control = <Input type={f.type ?? "text"} placeholder={f.placeholder} disabled={f.disabled} {...common} {...register(name)} />;
              }
              return (
                <div key={f.name} className={SPAN[f.span ?? 1]}>
                  <Field id={id} label={f.label} hint={f.hint} error={err(f.name)}>{control}</Field>
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
      {preview && <div>{preview(live as T)}</div>}
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      {!readOnly && (
        <div className="flex gap-2">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {submitLabel}
          </Button>
          {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
        </div>
      )}
    </form>
  );
}
