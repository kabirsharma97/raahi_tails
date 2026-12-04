import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageContext } from "@/lib/context";
import { getScenario } from "@/modules/planning/service";
import { Simulator } from "../_components/simulator";

export const metadata: Metadata = { title: "Scenario simulator" };

export default async function ScenarioPage({ params }: PageProps<"/planning/[id]">) {
  const { id } = await params;
  const { auth, propertyId } = await pageContext("planning.view");
  const found = await getScenario(propertyId, id);
  if (!found) notFound();
  return <Simulator scenarioId={id} initialName={found.scenario.name} initialNotes={found.scenario.notes ?? ""} initial={found.assumptions} canManage={auth.can("planning.manage")} />;
}
