import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { ScoreBadge } from "@/components/shared/score-badge";
import { Notice } from "@/components/shared/notice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { pageContext } from "@/lib/context";
import { formatINR } from "@/lib/time/format";
import { db } from "@/lib/db";
import { REQUIRED_DOCS } from "@/domain/scouting/documents";
import { listAttachments } from "@/modules/files/service";
import { listCriteria, loadCandidates } from "@/modules/scouting/service";
import { candidateFormDefaults } from "@/modules/scouting/view";
import { STATUS_OPTIONS } from "@/modules/scouting/fields";
import { CandidateForm } from "../_components/candidate-form";
import { ScoreForm } from "../_components/score-form";
import { FlagsPanel, type FlagView } from "../_components/flags-panel";
import { DocsPanel } from "../_components/docs-panel";
import { ArchiveButton } from "../_components/archive-button";

export const metadata: Metadata = { title: "Property" };

export default async function CandidatePage({ params }: PageProps<"/scouting/[id]">) {
  const { id } = await params;
  const { auth, propertyId } = await pageContext("scouting.view");
  const [a] = await loadCandidates(propertyId, [id]);
  if (!a) notFound();
  const { c } = a;
  const canManage = auth.can("scouting.manage");
  const [criteria, files, lease] = await Promise.all([listCriteria(propertyId), listAttachments(propertyId, "CandidateProperty", id), db.lease.findFirst({ where: { propertyId, candidateId: id }, select: { id: true } })]);

  const flags: FlagView[] = ([
    ...a.auto.map((f) => ({ key: `auto-${f.code}`, severity: f.severity, title: f.title, detail: f.detail, auto: true })),
    ...c.flags.map((f) => ({ key: f.id, id: f.id, severity: f.severity, title: f.title, detail: f.detail, auto: false, resolved: f.resolved })),
  ] as FlagView[]).sort((x, y) => Number(!!x.resolved) - Number(!!y.resolved) || (x.severity === y.severity ? 0 : x.severity === "CRITICAL" ? -1 : 1));
  const openCritical = flags.filter((f) => f.severity === "CRITICAL" && !f.resolved).length;

  const uploaded = new Set(files.map((f) => f.docType));
  const docs = REQUIRED_DOCS.map((d) => ({ type: d.type, label: d.label, core: d.core, uploaded: uploaded.has(d.type), na: c.docsNotApplicable.includes(d.type) }));
  const scoreRows = criteria.filter((k) => k.active).map((k) => { const s = c.scores.find((x) => x.criterionId === k.id); return { criterionId: k.id, label: k.label, description: k.description, weight: k.weight.toFixed(), score: s ? String(s.score) : "", rationale: s?.rationale ?? "" }; });

  return (
    <>
      <PageHeader title={c.name} description={[c.location, c.district].filter(Boolean).join(", ") || undefined}
        actions={<div className="flex gap-2">
          {c.status === "SELECTED" && canManage && auth.can("lease.manage") && !lease && <Link href={`/lease?from=${c.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Start lease from this</Link>}
          {canManage && <ArchiveButton candidateId={c.id} name={c.name} />}
        </div>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card><CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Screening score</CardTitle></CardHeader><CardContent><ScoreBadge score={a.ws.score?.toFixed(1) ?? null} coveragePct={a.ws.coveragePct.toFixed(0)} /></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Open critical flags</CardTitle></CardHeader><CardContent><span className={openCritical ? "text-lg font-semibold text-red-700" : "text-lg font-semibold"}>{openCritical}</span></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm font-medium text-muted-foreground">Documents still missing</CardTitle></CardHeader><CardContent><span className="text-lg font-semibold">{a.missing.length}</span> <span className="text-sm text-muted-foreground">of {REQUIRED_DOCS.length}</span></CardContent></Card>
      </div>
      <div className="mb-6 text-sm text-muted-foreground">Status: <StatusBadge>{STATUS_OPTIONS.find((o) => o.value === c.status)?.label}</StatusBadge> · Upfront lease cash (deposit + brokerage + advance rent): <strong className="text-foreground">{formatINR(a.upfront, { decimals: 0 })}</strong></div>
      <Notice title="Not a legal opinion">A score or an uploaded file never means this property is legally approved. Owner claims are unverified until checked against documents and the relevant authorities.</Notice>

      <div className="mt-6 space-y-8">
        <section aria-labelledby="flags"><h2 id="flags" className="mb-3 text-lg font-semibold">Red flags and open questions</h2><FlagsPanel candidateId={c.id} flags={flags} canManage={canManage} /></section>
        <section aria-labelledby="docs"><h2 id="docs" className="mb-3 text-lg font-semibold">Documents</h2>
          <DocsPanel candidateId={c.id} docs={docs} canManage={canManage} files={files.map((f) => ({ id: f.id, fileName: f.fileName, docType: f.docType, sizeBytes: f.sizeBytes, createdAt: f.createdAt.toISOString() }))} /></section>
        <section aria-labelledby="score"><h2 id="score" className="mb-3 text-lg font-semibold">Scorecard</h2><ScoreForm candidateId={c.id} rows={scoreRows} readOnly={!canManage} /></section>
        <section aria-labelledby="details"><h2 id="details" className="mb-3 text-lg font-semibold">Details</h2><CandidateForm candidateId={c.id} defaults={candidateFormDefaults(c)} readOnly={!canManage} /></section>
      </div>
    </>
  );
}
