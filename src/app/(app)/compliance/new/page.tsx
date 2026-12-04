import type { Metadata } from "next";
import { pageContext } from "@/lib/context";
import { ComplianceForm } from "../_components/compliance-form";

export const metadata: Metadata = { title: "Add compliance item" };

export default async function NewItem() {
  await pageContext("compliance.manage");
  return <ComplianceForm defaults={{ name: "", category: "OTHER", authority: "", registrationNumber: "", issueDate: "", expiryDate: "", nextInspectionDate: "", inspectionEveryMonths: "", responsiblePerson: "", status: "NOT_STARTED", applicability: "TO_CONFIRM", renewalInstructions: "", notes: "" }} />;
}
