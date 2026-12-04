import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { toYMD } from "@/domain/dates";
import { AssetForm } from "../../_components/asset-form";

export const metadata: Metadata = { title: "Edit asset" };

export default async function EditAsset({ params }: PageProps<"/investment/assets/[id]">) {
  const { id } = await params;
  const { propertyId } = await pageContext("investment.manage");
  const a = await db.fixedAsset.findFirst({ where: { id, propertyId, voidedAt: null } });
  if (!a) notFound();
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{a.name}</h2>
      <AssetForm assetId={a.id} defaults={{ usefulLifeMonths: String(a.usefulLifeMonths), inServiceDate: a.inServiceDate ? toYMD(a.inServiceDate) : "", salvageValue: a.salvageValue.toFixed(2) }} />
    </div>
  );
}
