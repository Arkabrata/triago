"use client";

import { useId, useState } from "react";

/**
 * Small dependency-free SVG charts. Conventions (shared by every chart):
 * thin 2px lines, bars with a rounded end at the data value and a 2px gap,
 * faint grid, a legend for 2+ series, a hover tooltip, and a "Show data"
 * table so values never depend on colour alone.
 */

export type Series = { key: string; label: string; color: string; dashed?: boolean };
type Row = { label: string; values: Record<string, number | null> };

const W = 640;
const PAD = { top: 12, right: 12, bottom: 28, left: 36 };

function niceMax(v: number) {
  if (v <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  // Finer steps keep headroom small (24 → 25, 26 → 30, 6 → 6).
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((c) => n <= c) ?? 10;
  return Math.round(step * pow * 100) / 100;
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-80">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <svg width="16" height="8" aria-hidden>
            <line x1="0" y1="4" x2="16" y2="4" stroke={s.color} strokeWidth="3" strokeDasharray={s.dashed ? "4 3" : undefined} strokeLinecap="round" />
          </svg>
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function DataTable({ rows, series, caption }: { rows: Row[]; series: Series[]; caption: string }) {
  return (
    <details className="text-xs">
      <summary className="cursor-pointer opacity-70">Show data</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th className="py-1 pr-3 font-medium"> </th>
              {series.map((s) => <th key={s.key} className="py-1 pr-3 text-right font-medium">{s.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-black/5 dark:border-white/10">
                <td className="py-1 pr-3">{r.label}</td>
                {series.map((s) => <td key={s.key} className="py-1 pr-3 text-right">{r.values[s.key] ?? "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Tooltip({ x, y, title, lines }: { x: number; y: number; title: string; lines: { color: string; label: string; value: string }[] }) {
  // Positioned in % of the SVG box so it scales with the chart.
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 min-w-32 -translate-x-1/2 -translate-y-full rounded-md border border-black/10 bg-background px-2.5 py-1.5 text-xs shadow-md dark:border-white/15"
      style={{ left: `${(x / W) * 100}%`, top: `calc(${y}% - 6px)` }}
    >
      <p className="font-medium">{title}</p>
      {lines.map((l) => (
        <p key={l.label} className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: l.color }} />
          <span className="opacity-80">{l.label}</span>
          <span className="ml-auto pl-3 tabular-nums">{l.value}</span>
        </p>
      ))}
    </div>
  );
}

function YGrid({ max, h, unit }: { max: number; h: number; unit?: string }) {
  // Whole-number gridlines: split into 4 when that divides evenly, else 5 (e.g. 50 → 0,10,…,50).
  const parts = max % 4 === 0 ? 4 : max % 5 === 0 ? 5 : max % 2 === 0 ? 2 : 1;
  const ticks = Array.from({ length: parts + 1 }, (_, i) => (i / parts) * max);
  return (
    <g>
      {ticks.map((t) => {
        const y = PAD.top + (1 - t / max) * (h - PAD.top - PAD.bottom);
        return (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="var(--chart-grid)" />
            <text x={PAD.left - 6} y={y + 3} textAnchor="end" fontSize="10" fill="var(--chart-axis)">
              {Number.isInteger(t) ? t : t.toFixed(1)}
              {unit ?? ""}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Line chart with a hover crosshair. Null values are gaps (e.g. days not reached yet). */
export function LineChart({ rows, series, height = 220, caption }: { rows: Row[]; series: Series[]; height?: number; caption: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const all = rows.flatMap((r) => series.map((s) => r.values[s.key] ?? 0));
  const max = niceMax(Math.max(0, ...all));
  const plotW = W - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (rows.length > 1 ? (i / (rows.length - 1)) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + (1 - v / max) * plotH;
  const labelEvery = Math.ceil(rows.length / 8);

  return (
    <figure className="space-y-2">
      <Legend series={series} />
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-labelledby={`${id}-cap`}>
          <title id={`${id}-cap`}>{caption}</title>
          <YGrid max={max} h={height} />
          {rows.map((r, i) =>
            i % labelEvery === 0 || i === rows.length - 1 ? (
              <text key={r.label} x={x(i)} y={height - 8} textAnchor={i === 0 ? "start" : i === rows.length - 1 ? "end" : "middle"} fontSize="10" fill="var(--chart-axis)">{r.label}</text>
            ) : null,
          )}
          {[...series].reverse().map((s) => {
            // Drawn in reverse so the first (primary) series sits on top.
            // Split into segments at nulls so missing days aren't drawn.
            const segments: string[] = [];
            let current = "";
            rows.forEach((r, i) => {
              const v = r.values[s.key];
              if (v === null || v === undefined) {
                if (current) segments.push(current);
                current = "";
              } else current += `${current ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
            });
            if (current) segments.push(current);
            return segments.map((d, j) => (
              <path key={`${s.key}-${j}`} d={d} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" strokeLinecap="round" />
            ));
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={height - PAD.bottom} stroke="var(--chart-axis)" strokeDasharray="2 3" />
              {series.map((s) => {
                const v = rows[hover].values[s.key];
                return v === null || v === undefined ? null : (
                  <circle key={s.key} cx={x(hover)} cy={y(v)} r="4" fill={s.color} stroke="var(--background)" strokeWidth="2" />
                );
              })}
            </g>
          )}
          {/* Hit areas wider than the marks. */}
          {rows.map((r, i) => (
            <rect
              key={r.label}
              x={x(i) - plotW / Math.max(rows.length - 1, 1) / 2}
              y={PAD.top}
              width={plotW / Math.max(rows.length - 1, 1)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </svg>
        {hover !== null && (
          <Tooltip
            x={x(hover)}
            y={(PAD.top / height) * 100 + 8}
            title={rows[hover].label}
            lines={series.map((s) => ({ color: s.color, label: s.label, value: String(rows[hover].values[s.key] ?? "—") }))}
          />
        )}
      </div>
      <DataTable rows={rows} series={series} caption={caption} />
    </figure>
  );
}

/** Stacked area chart (first series at the bottom). Used for cumulative flow. */
export function StackedAreaChart({ rows, series, height = 220, caption }: { rows: Row[]; series: Series[]; height?: number; caption: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const totals = rows.map((r) => series.reduce((n, s) => n + (r.values[s.key] ?? 0), 0));
  const max = niceMax(Math.max(0, ...totals));
  const plotW = W - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (rows.length > 1 ? (i / (rows.length - 1)) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + (1 - v / max) * plotH;
  const valid = rows.map((r) => series.some((s) => r.values[s.key] !== null && r.values[s.key] !== undefined));
  const lastValid = valid.lastIndexOf(true);
  const labelEvery = Math.ceil(rows.length / 8);

  const bands = series.map((s, si) => {
    const lower = (i: number) => series.slice(0, si).reduce((n, p) => n + (rows[i].values[p.key] ?? 0), 0);
    const upper = (i: number) => lower(i) + (rows[i].values[s.key] ?? 0);
    const idx = rows.map((_, i) => i).filter((i) => i <= lastValid);
    if (!idx.length) return null;
    const top = idx.map((i) => `${x(i).toFixed(1)},${y(upper(i)).toFixed(1)}`).join(" L");
    const bottom = [...idx].reverse().map((i) => `${x(i).toFixed(1)},${y(lower(i)).toFixed(1)}`).join(" L");
    return <path key={s.key} d={`M${top} L${bottom} Z`} fill={s.color} fillOpacity="0.85" stroke="var(--background)" strokeWidth="2" strokeLinejoin="round" />;
  });

  return (
    <figure className="space-y-2">
      <Legend series={[...series].reverse()} />
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-labelledby={`${id}-cap`}>
          <title id={`${id}-cap`}>{caption}</title>
          <YGrid max={max} h={height} />
          {rows.map((r, i) =>
            i % labelEvery === 0 || i === rows.length - 1 ? (
              <text key={r.label} x={x(i)} y={height - 8} textAnchor={i === 0 ? "start" : i === rows.length - 1 ? "end" : "middle"} fontSize="10" fill="var(--chart-axis)">{r.label}</text>
            ) : null,
          )}
          {bands}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={height - PAD.bottom} stroke="var(--chart-axis)" strokeDasharray="2 3" />}
          {rows.map((r, i) => (
            <rect
              key={r.label}
              x={x(i) - plotW / Math.max(rows.length - 1, 1) / 2}
              y={PAD.top}
              width={plotW / Math.max(rows.length - 1, 1)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => (valid[i] ? setHover(i) : setHover(null))}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </svg>
        {hover !== null && (
          <Tooltip
            x={x(hover)}
            y={(PAD.top / height) * 100 + 8}
            title={rows[hover].label}
            lines={[...series].reverse().map((s) => ({ color: s.color, label: s.label, value: String(rows[hover].values[s.key] ?? 0) }))}
          />
        )}
      </div>
      <DataTable rows={rows} series={series} caption={caption} />
    </figure>
  );
}

/** Vertical grouped bars (one group per row). Used for velocity. */
export function GroupedBarChart({ rows, series, height = 220, caption }: { rows: Row[]; series: Series[]; height?: number; caption: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const max = niceMax(Math.max(0, ...rows.flatMap((r) => series.map((s) => r.values[s.key] ?? 0))));
  const plotW = W - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const groupW = plotW / Math.max(rows.length, 1);
  const barW = Math.min(28, (groupW * 0.7 - 2 * (series.length - 1)) / series.length);
  const y = (v: number) => PAD.top + (1 - v / max) * plotH;
  const base = height - PAD.bottom;

  return (
    <figure className="space-y-2">
      <Legend series={series} />
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-labelledby={`${id}-cap`}>
          <title id={`${id}-cap`}>{caption}</title>
          <YGrid max={max} h={height} />
          {rows.map((r, i) => {
            const cx = PAD.left + groupW * (i + 0.5);
            const start = cx - (series.length * barW + 2 * (series.length - 1)) / 2;
            return (
              <g key={r.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={PAD.left + groupW * i} y={PAD.top} width={groupW} height={plotH} fill={hover === i ? "var(--chart-grid)" : "transparent"} />
                {series.map((s, si) => {
                  const v = r.values[s.key] ?? 0;
                  const top = y(v);
                  const h = base - top;
                  const bx = start + si * (barW + 2);
                  const rr = Math.min(4, h, barW / 2);
                  // Rounded at the data end only, square on the baseline.
                  const d = h <= 0 ? "" : `M${bx},${base} V${top + rr} Q${bx},${top} ${bx + rr},${top} H${bx + barW - rr} Q${bx + barW},${top} ${bx + barW},${top + rr} V${base} Z`;
                  return <path key={s.key} d={d} fill={s.color} />;
                })}
                <text x={cx} y={height - 8} textAnchor="middle" fontSize="10" fill="var(--chart-axis)">{r.label}</text>
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <Tooltip
            x={PAD.left + groupW * (hover + 0.5)}
            y={(PAD.top / height) * 100 + 8}
            title={rows[hover].label}
            lines={series.map((s) => ({ color: s.color, label: s.label, value: String(rows[hover].values[s.key] ?? 0) }))}
          />
        )}
      </div>
      <DataTable rows={rows} series={series} caption={caption} />
    </figure>
  );
}

/** Horizontal bars, stacked when there are several series; totals labelled at the bar end. */
export function HBarChart({ rows, series, caption, unit = "" }: { rows: Row[]; series: Series[]; caption: string; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const rowH = 26;
  const labelW = 130;
  const height = rows.length * rowH + 8;
  const totals = rows.map((r) => series.reduce((n, s) => n + (r.values[s.key] ?? 0), 0));
  const max = Math.max(1, ...totals);
  const plotW = W - labelW - 48;

  return (
    <figure className="space-y-2">
      <Legend series={series} />
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-labelledby={`${id}-cap`}>
          <title id={`${id}-cap`}>{caption}</title>
          {rows.map((r, i) => {
            const top = 4 + i * rowH;
            const barH = 14;
            let acc = 0;
            const segments = series.map((s, si) => {
              const v = r.values[s.key] ?? 0;
              const w = (v / max) * plotW;
              const x0 = labelW + (acc / max) * plotW + (si > 0 && acc > 0 ? 2 : 0);
              acc += v;
              const isLast = series.slice(si + 1).every((n) => !(r.values[n.key] ?? 0));
              const width = Math.max(0, w - (si > 0 && acc - v > 0 ? 2 : 0));
              if (width <= 0) return null;
              const rr = isLast ? Math.min(4, width, barH / 2) : 0;
              const y0 = top + (rowH - barH) / 2 - 3;
              const d = `M${x0},${y0} H${x0 + width - rr} Q${x0 + width},${y0} ${x0 + width},${y0 + rr} V${y0 + barH - rr} Q${x0 + width},${y0 + barH} ${x0 + width - rr},${y0 + barH} H${x0} Z`;
              return <path key={s.key} d={d} fill={s.color} />;
            });
            return (
              <g key={r.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x="0" y={top - 3} width={W} height={rowH} fill={hover === i ? "var(--chart-grid)" : "transparent"} />
                <text x={labelW - 8} y={top + rowH / 2 - 2} textAnchor="end" fontSize="11" fill="currentColor">
                  {r.label.length > 20 ? `${r.label.slice(0, 19)}…` : r.label}
                </text>
                {segments}
                <text x={labelW + (totals[i] / max) * plotW + 6} y={top + rowH / 2 - 2} fontSize="11" fill="var(--chart-axis)">
                  {totals[i]}
                  {unit}
                </text>
              </g>
            );
          })}
        </svg>
        {hover !== null && series.length > 1 && (
          <Tooltip
            x={labelW + (totals[hover] / max) * plotW}
            y={((4 + hover * rowH) / height) * 100}
            title={rows[hover].label}
            lines={series.map((s) => ({ color: s.color, label: s.label, value: String(rows[hover].values[s.key] ?? 0) }))}
          />
        )}
      </div>
      <DataTable rows={rows} series={series} caption={caption} />
    </figure>
  );
}
