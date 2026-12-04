import type { Metadata } from "next";
import { DataTable } from "@/components/shared/data-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageContextAny } from "@/lib/context";
import { formatDate } from "@/lib/time/format";
import { listAssignableUsers, listTasks } from "@/modules/staff/service";
import { TaskForm, TaskToggle } from "../_components/staff-forms";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage() {
  const { auth, user, property, propertyId } = await pageContextAny(["staff.view", "tasks.own"]);
  const manage = auth.can("staff.manage");
  const [tasks, users] = await Promise.all([listTasks(propertyId, manage ? null : user.id), manage ? listAssignableUsers(property.businessId) : Promise.resolve([])]);
  const name = new Map(users.map((u) => [u.id, u.name]));
  return (
    <div className="space-y-8">
      <DataTable rows={tasks} rowKey={(t) => t.id} empty={<p className="text-sm text-muted-foreground">{manage ? "No tasks yet." : "Nothing assigned to you."}</p>} columns={[
        { header: "Done", cell: (t) => <TaskToggle id={t.id} done={t.status === "DONE"} title={t.title} /> },
        { header: "Task", cell: (t) => <div><p className={t.status === "DONE" ? "line-through opacity-60" : "font-medium"}>{t.title}</p>{t.details && <p className="text-xs text-muted-foreground">{t.details}</p>}</div> },
        ...(manage ? [{ header: "Assigned to", cell: (t: (typeof tasks)[number]) => (t.assigneeId ? name.get(t.assigneeId) ?? "—" : "Unassigned") }] : []),
        { header: "Due", cell: (t) => (t.dueDate ? formatDate(t.dueDate) : "—") },
      ]} />
      {manage && <Card><CardHeader><CardTitle className="text-base">Add a task</CardTitle></CardHeader><CardContent><TaskForm users={users.map((u) => ({ id: u.id, label: `${u.name} (${u.role.toLowerCase()})` }))} /></CardContent></Card>}
    </div>
  );
}
