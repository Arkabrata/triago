"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { getCurrentContext } from "@/lib/session";
import * as svc from "@/lib/project-service";
import type { TaskStatusT } from "@/lib/projects";

export type FormState = { error?: string; ok?: string };

function message(error: unknown) {
  if (error instanceof ZodError) return error.issues[0]?.message ?? "Invalid input";
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const optPoints = (v: string) => (v === "" ? null : Number(v));
const optDate = (v: string) => (v === "" ? null : new Date(v));
const labels = (v: string) => [...new Set(v.split(",").map((l) => l.trim()).filter(Boolean))];

export async function createProject(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  let key: string;
  try {
    const p = await svc.createProject(ctx, { name: str(fd, "name"), key: str(fd, "key"), description: str(fd, "description") });
    key = p.key;
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath("/projects");
  redirect(`/projects/${key}`);
}

export async function setProjectStatus(key: string, fd: FormData) {
  const ctx = await getCurrentContext();
  await svc.updateProjectStatus(ctx, key, str(fd, "status"));
  revalidatePath(`/projects/${key}`);
  revalidatePath("/projects");
}

export async function createSprint(key: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    await svc.createSprint(ctx, key, {
      name: str(fd, "name"),
      goal: str(fd, "goal"),
      startDate: str(fd, "startDate"),
      endDate: str(fd, "endDate"),
    });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath(`/projects/${key}`);
  return { ok: "Sprint created." };
}

export async function quickAddTask(key: string, status: TaskStatusT, sprintId: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    await svc.createTask(ctx, key, { title: str(fd, "title"), status, sprintId });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath(`/projects/${key}`);
  return {};
}

/** Called by the drag-and-drop board. Returns an error message instead of throwing. */
export async function moveTaskAction(key: string, taskId: string, status: TaskStatusT, beforeTaskId: string | null) {
  const ctx = await getCurrentContext();
  try {
    await svc.moveTask(ctx, taskId, status, beforeTaskId);
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath(`/projects/${key}`);
  return {};
}

export async function updateTask(key: string, number: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    await svc.updateTask(ctx, key, number, {
      title: str(fd, "title"),
      description: str(fd, "description"),
      status: str(fd, "status") as TaskStatusT,
      priority: str(fd, "priority") as "MEDIUM",
      storyPoints: optPoints(str(fd, "storyPoints")),
      dueDate: optDate(str(fd, "dueDate")),
      workType: str(fd, "workType") as "PROJECT",
      sprintId: str(fd, "sprintId") || null,
      labels: labels(str(fd, "labels")),
      assigneeEmails: fd.getAll("assignees").map(String),
    });
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath(`/projects/${key}`);
  revalidatePath(`/projects/${key}/tasks/${number}`);
  return { ok: "Saved." };
}

const taskPath = (key: string, number: number) => `/projects/${key}/tasks/${number}`;

export async function addSubtask(key: string, number: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    await svc.addSubtask(ctx, key, number, str(fd, "title"));
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath(taskPath(key, number));
  return {};
}

export async function toggleSubtask(key: string, number: number, subtaskId: string) {
  const ctx = await getCurrentContext();
  await svc.toggleSubtask(ctx, subtaskId);
  revalidatePath(taskPath(key, number));
  revalidatePath(`/projects/${key}`);
}

export async function deleteSubtask(key: string, number: number, subtaskId: string) {
  const ctx = await getCurrentContext();
  await svc.deleteSubtask(ctx, subtaskId);
  revalidatePath(taskPath(key, number));
}

export async function addDependency(key: string, number: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    const raw = str(fd, "blocker").toUpperCase().replace(`${key}-`, "").replace("#", "");
    await svc.addDependency(ctx, key, number, Number(raw));
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath(taskPath(key, number));
  return {};
}

export async function removeDependency(key: string, number: number, blockerId: string) {
  const ctx = await getCurrentContext();
  await svc.removeDependency(ctx, key, number, blockerId);
  revalidatePath(taskPath(key, number));
}

export async function addTaskComment(key: string, number: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    await svc.addTaskComment(ctx, key, number, str(fd, "body"));
  } catch (e) {
    return { error: message(e) };
  }
  revalidatePath(taskPath(key, number));
  return {};
}
