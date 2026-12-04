"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { run } from "@/lib/actions";
import { actionContext } from "@/lib/context";
import * as S from "./schema";
import * as svc from "./service";

const id = z.string().min(1);
const refresh = () => { revalidatePath("/staff", "layout"); revalidatePath("/"); revalidatePath("/ledger", "layout"); };
const manage = () => actionContext("staff.manage");

export async function createEmployeeAction(v: S.EmployeeInput) { return run(async () => { const { user, propertyId, ip, auth } = await manage(); await svc.createEmployee(user, propertyId, S.employeeSchema.parse(v), auth.can("staff.salary"), ip); refresh(); }); }
export async function updateEmployeeAction(eid: string, v: S.EmployeeInput) { return run(async () => { const { user, propertyId, ip, auth } = await manage(); await svc.updateEmployee(user, propertyId, id.parse(eid), S.employeeSchema.parse(v), auth.can("staff.salary"), ip); refresh(); }); }
export async function endEmploymentAction(eid: string, date: string) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.endEmployment(user, propertyId, id.parse(eid), z.string().parse(date), ip); refresh(); }); }
export async function markAttendanceAction(v: S.AttendanceInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.markAttendance(user, propertyId, S.attendanceSchema.parse(v), ip); refresh(); }); }
export async function requestLeaveAction(v: S.LeaveInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.requestLeave(user, propertyId, S.leaveSchema.parse(v), ip); refresh(); }); }
export async function decideLeaveAction(lid: string, approve: boolean) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.decideLeave(user, propertyId, id.parse(lid), approve, ip); refresh(); }); }
export async function paySalaryAction(v: S.SalaryInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("staff.salary"); await svc.paySalary(user, propertyId, S.salarySchema.parse(v), ip); refresh(); }); }
export async function voidSalaryAction(pid: string, v: S.ReasonInput) { return run(async () => { const { user, propertyId, ip } = await actionContext("staff.salary"); await svc.voidSalary(user, propertyId, id.parse(pid), S.reasonSchema.parse(v), ip); refresh(); }); }
export async function createTaskAction(v: S.TaskInput) { return run(async () => { const { user, propertyId, ip } = await manage(); await svc.createTask(user, propertyId, S.taskSchema.parse(v), ip); refresh(); }); }
export async function setTaskDoneAction(tid: string, done: boolean) { return run(async () => { const { user, propertyId, ip, auth } = await actionContext("tasks.own"); await svc.setTaskDone(user, propertyId, id.parse(tid), done, auth.can("staff.manage"), ip); refresh(); }); }
