import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { pageContext } from "@/lib/context";
import { defaults } from "@/modules/scouting/schema";
import { CandidateForm } from "../_components/candidate-form";

export const metadata: Metadata = { title: "Add property" };

export default async function NewCandidate() {
  await pageContext("scouting.manage");
  return (
    <>
      <PageHeader title="Add candidate property" description="Enter what you know now; you can complete the rest after visits." />
      <CandidateForm defaults={defaults} />
    </>
  );
}
