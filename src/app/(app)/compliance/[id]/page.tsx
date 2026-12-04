import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Attachments } from "@/components/files/attachments";
import { pageContext } from "@/lib/context";
import { db } from "@/lib/db";
import { todayInKolkata } from "@/lib/time/format";
import { listAttachments } from "@/modules/files/service";
import { complianceFormDefaults } from "@/modules/compliance/service";
import { ComplianceForm } from "../_components/compliance-form";
import { ArchiveItemButton, InspectionDone } from "../_components/row-actions";

export const metadata: Metadata = { title: "Compliance item" };

export default async function ItemPage({ params }: PageProps<"/compliance/[id]">) {
  const { id } = await params;
  const { auth, propertyId } = await pageContext("compliance.view");
  const c = await db.complianceItem.findFirst({ where: { id, propertyId, archivedAt: null } });
  if (!c) notFound();
  const files = await listAttachments(propertyId, "ComplianceItem", id);
  const manage = auth.can("compliance.manage");
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{c.name}</h2>
        {manage && <ArchiveItemButton id={c.id} name={c.name} />}</div>
      {manage && c.nextInspectionDate && <section><h3 className="mb-2 text-sm font-semibold">Inspection done?</h3><InspectionDone id={c.id} today={todayInKolkata()} label={c.inspectionEveryMonths ? `Done — schedule next in ${c.inspectionEveryMonths} mo` : "Done — clear date"} /></section>}
      <section><h3 className="mb-3 text-lg font-semibold">Details</h3><ComplianceForm itemId={c.id} defaults={complianceFormDefaults(c)} readOnly={!manage} /></section>
      <section><h3 className="mb-3 text-lg font-semibold">Documents</h3>
        <Attachments entityType="ComplianceItem" entityId={c.id} canManage={manage} docTypes={[{ type: "certificate", label: "Certificate / licence" }, { type: "application", label: "Application" }, { type: "receipt", label: "Fee receipt" }, { type: "inspection_report", label: "Inspection report" }]}
          rows={files.map((f) => ({ id: f.id, fileName: f.fileName, docType: f.docType, sizeBytes: f.sizeBytes, createdAt: f.createdAt.toISOString() }))} /></section>
    </div>
  );
}
