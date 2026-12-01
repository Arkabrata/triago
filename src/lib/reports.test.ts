import { test } from "node:test";
import assert from "node:assert/strict";
import { daysBetween, median, sprintSeries, stateAt, ticketStats, velocity } from "./reports";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const at = (s: string) => new Date(s);
const ev = (type: string, when: string, data: unknown) => ({ type, createdAt: at(when), data });

const sprint = { id: "s1", name: "Sprint 1", startDate: d("2026-11-02"), endDate: d("2026-11-05") };

// Task A: 5 points, planned into the sprint, done on day 3.
const A = {
  events: [
    ev("created", "2026-11-01T09:00:00Z", { status: "TODO", points: 5, sprintId: "s1" }),
    ev("status", "2026-11-02T10:00:00Z", { from: "TODO", to: "IN_PROGRESS" }),
    ev("status", "2026-11-04T15:00:00Z", { from: "IN_PROGRESS", to: "DONE" }),
  ],
};
// Task B: 3 points, re-estimated to 8 on day 2, never finished.
const B = {
  events: [
    ev("created", "2026-11-01T09:00:00Z", { status: "TODO", points: 3, sprintId: "s1" }),
    ev("points", "2026-11-03T12:00:00Z", { from: 3, to: 8 }),
  ],
};
// Task C: added mid-sprint on day 3 (scope change), done the same day.
const C = {
  events: [
    ev("created", "2026-11-04T08:00:00Z", { status: "TODO", points: 2, sprintId: null }),
    ev("sprint", "2026-11-04T09:00:00Z", { from: null, to: "s1", points: 2 }),
    ev("status", "2026-11-04T17:00:00Z", { from: "TODO", to: "DONE" }),
  ],
};
// Task D: in another sprint; must never count.
const D = { events: [ev("created", "2026-11-01T09:00:00Z", { status: "TODO", points: 13, sprintId: "s2" })] };

test("stateAt replays events in order and ignores the future", () => {
  assert.equal(stateAt(A.events, at("2026-10-31T00:00:00Z")), null);
  assert.deepEqual(stateAt(A.events, at("2026-11-03T00:00:00Z")), { status: "IN_PROGRESS", points: 5, sprintId: "s1" });
  assert.equal(stateAt(B.events, at("2026-11-03T23:00:00Z"))?.points, 8);
});

test("daysBetween is inclusive and UTC-aligned", () => {
  assert.equal(daysBetween(at("2026-11-02T18:00:00Z"), at("2026-11-05T01:00:00Z")).length, 4);
});

test("burndown tracks remaining points, re-estimates and scope changes", () => {
  const now = at("2026-11-10T00:00:00Z");
  const series = sprintSeries(sprint, [A, B, C, D], now);
  assert.deepEqual(
    series.map((x) => [x.scope, x.remaining]),
    [
      [8, 8], // day 1: A(5) + B(3)
      [13, 13], // day 2: B re-estimated to 8
      [15, 8], // day 3: C added (+2); A and C done
      [15, 8], // day 4: unchanged
    ],
  );
  assert.equal(series[0].ideal, 8);
  assert.equal(series.at(-1)!.ideal, 0);
  assert.deepEqual(series[2].byColumn, { TODO: 1, IN_PROGRESS: 0, REVIEW: 0, DONE: 2 });
});

test("days after now are marked not elapsed and left empty", () => {
  const series = sprintSeries(sprint, [A, B], at("2026-11-03T12:00:00Z"));
  assert.deepEqual(series.map((x) => x.elapsed), [true, true, false, false]);
  assert.equal(series[3].scope, 0);
});

test("velocity: committed at sprint start, completed by its end", () => {
  const [v] = velocity([sprint], [A, B, C, D], at("2026-11-10T00:00:00Z"));
  assert.deepEqual({ committed: v.committed, completed: v.completed }, { committed: 8, completed: 7 });
});

test("ticket stats: SLA rate and resolution times", () => {
  const t = (created: string, started: string | null, resolved: string | null, due: string | null) => ({
    createdAt: at(created),
    workStartedAt: started ? at(started) : null,
    resolvedAt: resolved ? at(resolved) : null,
    slaDueAt: due ? at(due) : null,
    status: resolved ? "RESOLVED" : "OPEN",
    category: "Bug",
  });
  const stats = ticketStats([
    t("2026-11-01T00:00:00Z", "2026-11-01T02:00:00Z", "2026-11-01T10:00:00Z", "2026-11-02T00:00:00Z"), // met, 10h
    t("2026-11-01T00:00:00Z", "2026-11-01T04:00:00Z", "2026-11-03T00:00:00Z", "2026-11-02T00:00:00Z"), // missed, 48h
    t("2026-11-01T00:00:00Z", null, null, "2026-11-02T00:00:00Z"), // still open: ignored
  ]);
  assert.equal(stats.resolved, 2);
  assert.equal(stats.slaRate, 0.5);
  assert.equal(stats.avgQueue, 3);
  assert.equal(stats.avgTotal, 29);
  assert.equal(stats.medianTotal, 29);
});

test("median handles odd and even lengths", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});
