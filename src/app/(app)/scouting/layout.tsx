import { redirect } from "next/navigation";
import { pageContext } from "@/lib/context";

/** Scouting is a Phase 1 activity: once the property is Live the section is closed (data is kept). */
export default async function ScoutingLayout({ children }: LayoutProps<"/scouting">) {
  const { property } = await pageContext("scouting.view");
  if (property.stage !== "SETUP") redirect("/");
  return children;
}
