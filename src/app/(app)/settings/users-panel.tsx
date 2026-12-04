"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy, Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatDateTime } from "@/lib/time/format";
import { changeRoleAction, inviteUserAction, reissueLinkAction, setUserDisabledAction } from "@/modules/users/actions";
import { inviteUserSchema, type InviteUserInput } from "@/modules/users/schema";

interface Row { id: string; name: string; email: string; role: string; status: string; lastLoginAt: string | null }
const ROLES = ["OWNER", "PARTNER", "MANAGER", "STAFF"] as const;

function LinkBox({ link, onClose }: { link: string; onClose: () => void }) {
  return (
    <div className="rounded-lg border border-primary/30 bg-accent/50 p-3 text-sm">
      <p className="font-medium">One-time setup link — share it privately. It is shown only now.</p>
      <div className="mt-2 flex gap-2">
        <Input readOnly value={link} aria-label="Setup link" onFocus={(e) => e.currentTarget.select()} />
        <Button type="button" variant="outline" size="icon" aria-label="Copy link" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Copied"))}><Copy /></Button>
      </div>
      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={onClose}>Done</Button>
    </div>
  );
}

export function UsersPanel({ users, currentUserId }: { users: Row[]; currentUserId: string }) {
  const router = useRouter();
  const [link, setLink] = useState<string | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [disableTarget, setDisableTarget] = useState<Row | null>(null);
  const [pending, start] = useTransition();

  const { register, handleSubmit, control, reset, formState: { errors, isSubmitting }, setError } = useForm<InviteUserInput>({
    resolver: zodResolver(inviteUserSchema),
    defaultValues: { name: "", email: "", role: "MANAGER" },
  });

  async function invite(values: InviteUserInput) {
    const r = await inviteUserAction(values);
    if (!r.ok) {
      for (const [k, m] of Object.entries(r.fieldErrors ?? {})) if (m?.[0]) setError(k as keyof InviteUserInput, { message: m[0] });
      return void toast.error(r.message);
    }
    setLink(r.data!.link);
    setShowInvite(false);
    reset();
    router.refresh();
  }

  const act = (fn: () => Promise<{ ok: boolean; message?: string }>, ok: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.message);
      toast.success(ok);
      router.refresh();
    });

  return (
    <div className="space-y-4">
      {link && <LinkBox link={link} onClose={() => setLink(null)} />}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr><th className="px-3 py-2">Name</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Last sign-in</th><th className="px-3 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-3 py-2"><p className="font-medium">{u.name}</p><p className="text-xs text-muted-foreground">{u.email}</p></td>
                <td className="px-3 py-2">
                  <Select value={u.role} onValueChange={(v) => v && act(() => changeRoleAction(u.id, v), "Role updated")} disabled={pending}>
                    <SelectTrigger className="w-32" aria-label={`Role for ${u.name}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r.charAt(0) + r.slice(1).toLowerCase()}</SelectItem>)}</SelectContent>
                  </Select>
                </td>
                <td className="px-3 py-2"><Badge variant={u.status === "ACTIVE" ? "default" : "secondary"}>{u.status.toLowerCase()}</Badge></td>
                <td className="px-3 py-2 text-muted-foreground">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"}</td>
                <td className="px-3 py-2 text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" disabled={pending || u.status === "DISABLED"} onClick={() => start(async () => { const r = await reissueLinkAction(u.id); if (!r.ok) toast.error(r.message); else setLink(r.data!.link); })}>
                      {u.status === "INVITED" ? "New invite link" : "Reset password"}
                    </Button>
                    {u.status === "DISABLED"
                      ? <Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => setUserDisabledAction(u.id, false), "User enabled")}>Enable</Button>
                      : u.id !== currentUserId && <Button size="sm" variant="destructive" disabled={pending} onClick={() => setDisableTarget(u)}>Disable</Button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showInvite ? (
        <form onSubmit={handleSubmit(invite)} className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-3" noValidate>
          <Field id="inv-name" label="Name" error={errors.name?.message}><Input id="inv-name" {...register("name")} /></Field>
          <Field id="inv-email" label="Email" error={errors.email?.message}><Input id="inv-email" type="email" {...register("email")} /></Field>
          <Field id="inv-role" label="Role" error={errors.role?.message}>
            <Controller control={control} name="role" render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="inv-role" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r.charAt(0) + r.slice(1).toLowerCase()}</SelectItem>)}</SelectContent>
              </Select>
            )} />
          </Field>
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit" disabled={isSubmitting}>{isSubmitting && <Loader2 className="animate-spin" aria-hidden />} Create invite</Button>
            <Button type="button" variant="ghost" onClick={() => setShowInvite(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" onClick={() => setShowInvite(true)}><UserPlus aria-hidden /> Invite user</Button>
      )}

      <ConfirmDialog
        open={!!disableTarget}
        onOpenChange={(o) => !o && setDisableTarget(null)}
        title={`Disable ${disableTarget?.name}?`}
        description="They will be signed out immediately and cannot sign in until re-enabled. Their history is preserved."
        confirmLabel="Disable"
        destructive
        onConfirm={() => disableTarget && act(() => setUserDisabledAction(disableTarget.id, true), "User disabled")}
      />
    </div>
  );
}
