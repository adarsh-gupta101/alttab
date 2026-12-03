"use client";

import { useMemo, useState } from "react";
import { FileDrop, formatBytes, Pane, Segmented, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Mod { path: string; size: number }

function normalize(json: any): { mods: Mod[]; source: string } {
  if (json.inputs && json.outputs) {
    // esbuild metafile: attribute output bytes to inputs
    const mods: Mod[] = [];
    for (const out of Object.values<any>(json.outputs)) for (const [p, v] of Object.entries<any>(out.inputs ?? {})) mods.push({ path: p, size: v.bytesInOutput });
    return { mods, source: "esbuild metafile" };
  }
  const list: any[] = json.modules ?? json.children?.flatMap((c: any) => c.modules ?? []) ?? [];
  if (list.length) {
    const mods: Mod[] = [];
    const walk = (m: any) => {
      if (m.modules?.length) m.modules.forEach(walk);
      else mods.push({ path: String(m.name ?? m.identifier ?? "?").replace(/^\.\//, "").replace(/ \+ \d+ modules$/, ""), size: m.size ?? 0 });
    };
    list.forEach(walk);
    return { mods, source: "webpack stats" };
  }
  if (Array.isArray(json) && json[0]?.renderedLength !== undefined) return { mods: json.map((m: any) => ({ path: m.id ?? m.name, size: m.renderedLength })), source: "rollup" };
  if (json.files || json.results) {
    // source-map-explorer --json
    const files = json.results?.[0]?.files ?? json.files;
    return { mods: Object.entries<any>(files).map(([p, v]) => ({ path: p, size: v.size ?? v })), source: "source-map-explorer" };
  }
  throw new Error("Unrecognised format. Use `webpack --json > stats.json`, an esbuild metafile, or source-map-explorer --json.");
}

const pkgOf = (p: string) => {
  const m = p.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
  return m ? m[1] : "(your code)";
};

/* Squarified treemap */
function layout(items: { name: string; size: number }[], x: number, y: number, w: number, h: number) {
  const out: { name: string; size: number; x: number; y: number; w: number; h: number }[] = [];
  const total = items.reduce((s, i) => s + i.size, 0);
  let rest = items.map((i) => ({ ...i, area: (i.size / total) * w * h }));
  let rx = x, ry = y, rw = w, rh = h;
  while (rest.length) {
    const short = Math.min(rw, rh);
    let row: typeof rest = [];
    let worst = Infinity;
    for (const it of rest) {
      const cand = [...row, it];
      const s = cand.reduce((a, b) => a + b.area, 0);
      const wr = Math.max(...cand.map((c) => Math.max((short * short * c.area) / (s * s), (s * s) / (short * short * c.area))));
      if (wr > worst) break;
      worst = wr;
      row = cand;
    }
    const s = row.reduce((a, b) => a + b.area, 0);
    const thick = s / short;
    let off = 0;
    for (const r of row) {
      const len = r.area / thick;
      if (rw >= rh) out.push({ name: r.name, size: r.size, x: rx, y: ry + off, w: thick, h: len });
      else out.push({ name: r.name, size: r.size, x: rx + off, y: ry, w: len, h: thick });
      off += len;
    }
    if (rw >= rh) { rx += thick; rw -= thick; } else { ry += thick; rh -= thick; }
    rest = rest.slice(row.length);
  }
  return out;
}

const HUES = [270, 200, 150, 30, 330, 90, 0, 240, 180, 60];

export default function Bundle() {
  const [data, setData] = useState<{ mods: Mod[]; source: string } | null>(null);
  const [err, setErr] = useState("");
  const [group, setGroup] = useState<"package" | "module">("package");
  async function load(f: File[]) {
    setErr("");
    try {
      setData(normalize(JSON.parse(await f[0].text())));
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  const items = useMemo(() => {
    if (!data) return [];
    if (group === "module") return [...data.mods].sort((a, b) => b.size - a.size).slice(0, 150).map((m) => ({ name: m.path, size: m.size }));
    const map = new Map<string, number>();
    data.mods.forEach((m) => map.set(pkgOf(m.path), (map.get(pkgOf(m.path)) ?? 0) + m.size));
    return [...map.entries()].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size);
  }, [data, group]);
  const total = items.reduce((s, i) => s + i.size, 0);
  const rects = useMemo(() => (items.length ? layout(items.filter((i) => i.size > 0), 0, 0, 1000, 560) : []), [items]);

  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept=".json"><p className="text-sm font-medium">Drop stats.json (webpack), meta.json (esbuild/Vite) or source-map-explorer JSON</p><p className="text-xs text-muted">webpack: <code>npx webpack --json &gt; stats.json</code> · esbuild: <code>metafile: true</code></p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {data && (
        <>
          <div className="flex items-center gap-3"><Segmented value={group} onChange={setGroup} options={[["package", "By package"], ["module", "By module"]]} /><span className="text-sm text-muted">{data.source} · {data.mods.length} modules · {formatBytes(total)}</span></div>
          <div className="relative overflow-hidden rounded-2xl border border-border bg-surface" style={{ aspectRatio: "1000 / 560" }}>
            {rects.map((r, i) => (
              <div key={r.name} title={`${r.name} · ${formatBytes(r.size)} (${((r.size / total) * 100).toFixed(1)}%)`} className="absolute overflow-hidden border border-white/40 p-1 text-[11px] leading-tight text-white" style={{ left: `${r.x / 10}%`, top: `${(r.y / 560) * 100}%`, width: `${r.w / 10}%`, height: `${(r.h / 560) * 100}%`, background: `oklch(0.6 0.13 ${HUES[i % HUES.length]})` }}>
                {r.w > 60 && r.h > 24 && <><div className="truncate font-semibold">{r.name}</div><div className="opacity-80">{formatBytes(r.size)}</div></>}
              </div>
            ))}
          </div>
          <Pane title="Largest" bodyClassName="max-h-96 overflow-auto">
            <table className="w-full text-[12.5px]"><tbody>{items.slice(0, 60).map((it) => <tr key={it.name} className="border-b border-border last:border-0"><td className="px-3 py-1 font-mono break-all">{it.name}</td><td className="w-40 px-3"><div className="h-2 rounded bg-accent" style={{ width: `${(it.size / items[0].size) * 100}%` }} /></td><td className="w-24 px-3 text-right tabular-nums">{formatBytes(it.size)}</td><td className="w-16 px-3 text-right text-faint tabular-nums">{((it.size / total) * 100).toFixed(1)}%</td></tr>)}</tbody></table>
          </Pane>
          <p className="text-xs text-faint">Sizes are pre-compression (what the bundler reports). Gzip/Brotli usually shrink JS by 65–80%.</p>
        </>
      )}
    </div>
  );
}
