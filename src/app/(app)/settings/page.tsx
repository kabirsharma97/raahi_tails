import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProperty, requirePermission } from "@/lib/auth/dal";
import { listUsers } from "@/modules/users/service";
import { PropertyForm } from "./property-form";
import { StageSwitch } from "./stage-switch";
import { UsersPanel } from "./users-panel";
import { TaxRatesPanel } from "./tax-rates-panel";
import { listTaxRates } from "@/modules/taxrates/service";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const auth = await requirePermission("settings.view");
  const property = (await getCurrentProperty(auth.user.businessId))!;
  const canManage = auth.can("settings.manage");
  const taxRates = await listTaxRates(property.id);
  const users = auth.can("users.manage") ? await listUsers(auth.user.businessId) : null;

  return (
    <>
      <PageHeader title="Settings" description="Property profile, business phase and user access." />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Property</CardTitle>
            <CardDescription>The minimum cash reserve drives runway alerts in the financial planner. It is your own threshold, not a regulatory figure.</CardDescription>
          </CardHeader>
          <CardContent>
            <PropertyForm
              readOnly={!canManage}
              defaults={{ name: property.name, district: property.district ?? "", address: property.address ?? "", minCashReserve: property.minCashReserve.toFixed(2) }}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">GST tax rates</CardTitle>
            <CardDescription>Configure the rates and treatments you use. Each expense picks its own rate; nothing is assumed to be the same across items. This is bookkeeping configuration, not tax advice.</CardDescription>
          </CardHeader>
          <CardContent><TaxRatesPanel canManage={canManage} rates={taxRates.map((t) => ({ id: t.id, name: t.name, ratePercent: t.ratePercent.toFixed(), treatment: t.treatment, active: t.active }))} /></CardContent>
        </Card>
        {canManage && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Business phase</CardTitle>
              <CardDescription>Controls which modules appear. Switching never copies or deletes data; everything entered in Phase 1 stays available in Phase 2.</CardDescription>
            </CardHeader>
            <CardContent><StageSwitch stage={property.stage} /></CardContent>
          </Card>
        )}
        {users && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Users & access</CardTitle>
              <CardDescription>Invite people and set their role. Invitees choose their own password via a one-time link (valid 72 hours).</CardDescription>
            </CardHeader>
            <CardContent><UsersPanel users={users.map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null, createdAt: u.createdAt.toISOString() }))} currentUserId={auth.user.id} /></CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
