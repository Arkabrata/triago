export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const;
export type TaskStatusT = (typeof TASK_STATUSES)[number];

export const taskStatusLabel: Record<TaskStatusT, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  REVIEW: "Review",
  DONE: "Done",
};

export const PROJECT_STATUSES = ["ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"] as const;
export const projectStatusLabel: Record<(typeof PROJECT_STATUSES)[number], string> = {
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};

export const WORK_TYPES = ["PROJECT", "INTERNAL"] as const;
export const STORY_POINTS = [1, 2, 3, 5, 8, 13, 21] as const;

export type SprintPhase = "upcoming" | "active" | "finished";
export function sprintPhase(s: { startDate: Date; endDate: Date }, now = new Date()): SprintPhase {
  if (now < s.startDate) return "upcoming";
  if (now > s.endDate) return "finished";
  return "active";
}

/** e.g. "WEB-12" */
export const taskKey = (projectKey: string, number: number) => `${projectKey}-${number}`;
