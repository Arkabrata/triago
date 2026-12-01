"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { TASK_STATUSES, taskStatusLabel, type TaskStatusT } from "@/lib/projects";
import { priorityStyle, type Priority } from "@/lib/tickets";
import { moveTaskAction } from "../actions";

export type BoardTask = {
  id: string;
  number: number;
  title: string;
  status: TaskStatusT;
  priority: Priority;
  storyPoints: number | null;
  labels: string[];
  assignees: string[];
  subtasksDone: number;
  subtasksTotal: number;
  waitingOn: number;
  dueDate: string | null;
  overdue: boolean;
};

type Move = { id: string; status: TaskStatusT; beforeId: string | null };

/** Applies a move to the local list so the card jumps immediately. */
function applyMove(tasks: BoardTask[], { id, status, beforeId }: Move) {
  const moving = tasks.find((t) => t.id === id);
  if (!moving) return tasks;
  const rest = tasks.filter((t) => t.id !== id);
  const moved = { ...moving, status };
  const index = beforeId ? rest.findIndex((t) => t.id === beforeId) : -1;
  if (index === -1) {
    // Put it after the last task in that column.
    const lastInColumn = rest.map((t) => t.status).lastIndexOf(status);
    rest.splice(lastInColumn + 1, 0, moved);
  } else {
    rest.splice(index, 0, moved);
  }
  return rest;
}

export function Board({
  projectKey,
  tasks,
  canEdit,
  quickAdd,
}: {
  projectKey: string;
  tasks: BoardTask[];
  canEdit: boolean;
  quickAdd: Record<TaskStatusT, React.ReactNode>;
}) {
  const [optimistic, addMove] = useOptimistic(tasks, applyMove);
  const [, startTransition] = useTransition();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function drop(status: TaskStatusT, beforeId: string | null) {
    const id = dragging;
    setDragging(null);
    setOver(null);
    if (!id || id === beforeId) return;
    startTransition(async () => {
      addMove({ id, status, beforeId });
      const res = await moveTaskAction(projectKey, id, status, beforeId);
      setError(res.error ?? null);
    });
  }

  /** Keyboard / no-drag alternative: move one column left or right. */
  function shift(task: BoardTask, dir: -1 | 1) {
    const next = TASK_STATUSES[TASK_STATUSES.indexOf(task.status) + dir];
    if (!next) return;
    startTransition(async () => {
      addMove({ id: task.id, status: next, beforeId: null });
      const res = await moveTaskAction(projectKey, task.id, next, null);
      setError(res.error ?? null);
    });
  }

  return (
    <div className="space-y-2">
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-3 overflow-x-auto pb-2">
        {TASK_STATUSES.map((status) => {
          const column = optimistic.filter((t) => t.status === status);
          const points = column.reduce((n, t) => n + (t.storyPoints ?? 0), 0);
          return (
            <section
              key={status}
              aria-label={taskStatusLabel[status]}
              onDragOver={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                setOver(`col:${status}`);
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop(status, null);
              }}
              className={`flex min-h-64 min-w-64 flex-1 shrink-0 flex-col gap-2 rounded-2xl bg-black/[0.035] p-2 dark:bg-white/[0.06] ${
                over === `col:${status}` ? "bg-accent/10 ring-2 ring-accent/50" : ""
              }`}
            >
              <header className="flex items-center justify-between px-1 text-sm font-medium">
                <span>
                  {taskStatusLabel[status]} <span className="opacity-50">{column.length}</span>
                </span>
                <span className="text-xs opacity-60">{points} pts</span>
              </header>
              {column.map((t) => (
                <article
                  key={t.id}
                  draggable={canEdit}
                  onDragStart={(e) => {
                    setDragging(t.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    setDragging(null);
                    setOver(null);
                  }}
                  onDragOver={(e) => {
                    if (!canEdit) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setOver(t.id);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    drop(status, t.id);
                  }}
                  className={`group animate-rise relative space-y-2 rounded-xl bg-surface p-3 text-sm shadow-[var(--shadow-card)] hover:-translate-y-px hover:shadow-[var(--shadow-lift)] ${
                    over === t.id ? "ring-2 ring-accent/60" : ""
                  } ${dragging === t.id ? "scale-[0.97] opacity-40" : ""} ${canEdit ? "cursor-grab active:cursor-grabbing" : ""}`}
                >
                  <Link href={`/projects/${projectKey}/tasks/${t.number}`} className="block hover:underline">
                    <span className="font-mono text-xs opacity-60">
                      {projectKey}-{t.number}
                    </span>{" "}
                    {t.title}
                  </Link>
                  {t.labels.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {t.labels.map((l) => (
                        <span key={l} className="rounded-full bg-accent/10 px-2 text-xs text-accent">
                          {l}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2 ${priorityStyle[t.priority]}`}>{t.priority.toLowerCase()}</span>
                    {t.storyPoints !== null && <span className="rounded-full bg-surface-2 px-2">{t.storyPoints} pt</span>}
                    {t.subtasksTotal > 0 && <span className="opacity-70">☑ {t.subtasksDone}/{t.subtasksTotal}</span>}
                    {t.waitingOn > 0 && <span className="text-red-600" title="Waiting on unfinished tasks">⛔ {t.waitingOn}</span>}
                    {t.dueDate && <span className={t.overdue ? "text-red-600" : "opacity-70"}>📅 {t.dueDate}</span>}
                    <span className="ml-auto truncate opacity-70">{t.assignees.join(", ")}</span>
                  </div>
                  {canEdit && (
                    <div className="absolute top-2 right-2 flex gap-0.5 rounded-lg bg-surface-2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                      <button type="button" onClick={() => shift(t, -1)} disabled={status === "TODO"} className="rounded-md px-1.5 py-0.5 text-xs hover:bg-surface-3 disabled:hidden" aria-label={`Move ${projectKey}-${t.number} left`}>
                        ←
                      </button>
                      <button type="button" onClick={() => shift(t, 1)} disabled={status === "DONE"} className="rounded-md px-1.5 py-0.5 text-xs hover:bg-surface-3 disabled:hidden" aria-label={`Move ${projectKey}-${t.number} right`}>
                        →
                      </button>
                    </div>
                  )}
                </article>
              ))}
              {canEdit && quickAdd[status]}
            </section>
          );
        })}
      </div>
    </div>
  );
}
