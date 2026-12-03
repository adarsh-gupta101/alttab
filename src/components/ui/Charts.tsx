"use client";

/** Tiny dependency-free SVG charts used by the analysis tools. */

export function LineChart({ series, height = 180, yLabel, xFormat = (x) => String(Math.round(x)), yFormat = (y) => String(Math.round(y)) }: {
  series: { name: string; color: string; points: [number, number][]; dots?: boolean }[];
  height?: number;
  yLabel?: string;
  xFormat?: (x: number) => string;
  yFormat?: (y: number) => string;
}) {
  const W = 800, H = height, L = 52, B = 22, T = 10, R = 10;
  const all = series.flatMap((s) => s.points);
  if (!all.length) return <p className="p-4 text-sm text-faint">No data points.</p>;
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || 1, y1 = Math.max(...ys, 0) * 1.08 || 1;
  const sx = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (y: number) => T + (1 - y / y1) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * y1);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} preserveAspectRatio="none">
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke="var(--color-border)" strokeDasharray="3 3" /><text x={L - 6} y={sy(t) + 3} textAnchor="end" fontSize="10" fill="var(--color-faint)">{yFormat(t)}</text></g>)}
        {[0, 0.5, 1].map((f) => <text key={f} x={sx(x0 + f * (x1 - x0))} y={H - 6} textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"} fontSize="10" fill="var(--color-faint)">{xFormat(x0 + f * (x1 - x0))}</text>)}
        {yLabel && <text x={4} y={T + 8} fontSize="10" fill="var(--color-faint)">{yLabel}</text>}
        {series.map((s) => (
          <g key={s.name}>
            {!s.dots && <polyline fill="none" stroke={s.color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" points={s.points.map((p) => `${sx(p[0])},${sy(p[1])}`).join(" ")} />}
            {s.dots && s.points.map((p, i) => <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r="2.4" fill={s.color} />)}
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap gap-3 px-2 pt-1 text-[11px] text-muted">{series.map((s) => <span key={s.name} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.name}</span>)}</div>
    </div>
  );
}

export function BarList({ items, format = (n) => n.toLocaleString(), max: maxN = 15, color = "var(--color-accent)" }: { items: [string, number][]; format?: (n: number) => string; max?: number; color?: string }) {
  const top = items.slice(0, maxN);
  const m = Math.max(...top.map((i) => i[1]), 1);
  return (
    <ul className="space-y-1 p-3 text-[12.5px]">
      {top.map(([k, v]) => (
        <li key={k} className="relative overflow-hidden rounded-md px-2 py-1">
          <div className="absolute inset-y-0 left-0 rounded-md opacity-15" style={{ width: `${(v / m) * 100}%`, background: color }} />
          <div className="relative flex justify-between gap-3"><span className="truncate font-mono" title={k}>{k}</span><span className="shrink-0 tabular-nums text-muted">{format(v)}</span></div>
        </li>
      ))}
      {!top.length && <li className="text-faint">Nothing yet.</li>}
    </ul>
  );
}

export function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3 shadow-card">
      <div className="text-[11px] text-faint">{label}</div>
      <div className="mt-0.5 text-lg font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function countBy<T>(arr: T[], key: (t: T) => string | undefined): [string, number][] {
  const m = new Map<string, number>();
  for (const a of arr) { const k = key(a); if (k !== undefined) m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m].sort((a, b) => b[1] - a[1]);
}
