"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { usePref } from "@/lib/storage";
import { Button, FileDrop, Pane, Status, TextArea, TextInput, Toggle } from "@/components/ui/kit";

type Node = { name: string; value: number; self: number; children: Map<string, Node> };

const SAMPLE = `main;handleRequest;parseJson;JSON.parse 120
main;handleRequest;parseJson;validate 45
main;handleRequest;db.query;pg.send 310
main;handleRequest;db.query;pg.parseRows 95
main;handleRequest;render;template.compile 60
main;handleRequest;render;template.exec;escapeHtml 85
main;handleRequest;render;template.exec 40
main;handleRequest;auth.verify;jwt.verify;crypto.verify 150
main;gc 70
main;eventLoop;timers 25
main;eventLoop;io.poll 55`;

/** Accepts collapsed/folded stacks ("a;b;c 12"); also Chrome .cpuprofile JSON. */
function build(text: string): Node {
  const root: Node = { name: "all", value: 0, self: 0, children: new Map() };
  const add = (frames: string[], n: number) => {
    let cur = root;
    root.value += n;
    for (const f of frames) {
      let c = cur.children.get(f);
      if (!c) cur.children.set(f, (c = { name: f, value: 0, self: 0, children: new Map() }));
      c.value += n;
      cur = c;
    }
    cur.self += n;
  };
  const t = text.trim();
  if (t.startsWith("{")) {
    const p = JSON.parse(t) as { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[]; hitCount?: number }[]; samples?: number[] };
    const byId = new Map(p.nodes.map((n) => [n.id, n]));
    const parent = new Map<number, number>();
    p.nodes.forEach((n) => n.children?.forEach((c) => parent.set(c, n.id)));
    const counts = new Map<number, number>();
    if (p.samples) p.samples.forEach((s) => counts.set(s, (counts.get(s) ?? 0) + 1));
    else p.nodes.forEach((n) => counts.set(n.id, n.hitCount ?? 0));
    for (const [id, n] of counts) {
      if (!n) continue;
      const frames: string[] = [];
      for (let cur: number | undefined = id; cur !== undefined; cur = parent.get(cur)) {
        const cf = byId.get(cur)!.callFrame;
        frames.unshift(cf.functionName || (cf.url ? `(anonymous ${cf.url.split("/").pop()}:${cf.lineNumber + 1})` : "(root)"));
      }
      add(frames[0] === "(root)" ? frames.slice(1) : frames, n);
    }
    return root;
  }
  for (const line of t.split(/\r?\n/)) {
    const m = /^(.*\S)\s+(\d+(?:\.\d+)?)$/.exec(line.trim());
    if (m) add(m[1].split(";"), +m[2]);
  }
  return root;
}

function hue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export default function Flame() {
  const [text, setText] = usePref("flame:text", SAMPLE);
  const [q, setQ] = useState("");
  const [icicle, setIcicle] = useState(false);
  const [path, setPath] = useState<string[]>([]);
  const d = useDeferredValue(text);
  const { root, err } = useMemo(() => { try { return { root: build(d), err: "" }; } catch (e) { return { root: null, err: (e as Error).message }; } }, [d]);
  const focus = useMemo(() => {
    let n = root;
    for (const p of path) n = n?.children.get(p) ?? n;
    return n;
  }, [root, path]);
  const rows = useMemo(() => {
    const out: { node: Node; x: number; w: number; depth: number; trail: string[] }[][] = [];
    if (!focus || !focus.value) return out;
    const walk = (n: Node, x: number, depth: number, trail: string[]) => {
      (out[depth] ??= []).push({ node: n, x, w: n.value / focus.value, depth, trail });
      let cx = x;
      for (const c of [...n.children.values()].sort((a, b) => a.name.localeCompare(b.name))) { walk(c, cx, depth + 1, [...trail, c.name]); cx += c.value / focus.value; }
    };
    walk(focus, 0, 0, path);
    return out;
  }, [focus, path]);
  const top = useMemo(() => {
    const m = new Map<string, number>();
    const walk = (n: Node) => { if (n.self) m.set(n.name, (m.get(n.name) ?? 0) + n.self); n.children.forEach(walk); };
    if (root) walk(root);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 12);
  }, [root]);
  const ordered = icicle ? rows : [...rows].reverse();
  const total = root?.value ?? 0;
  const matched = q ? rows.flat().filter((r) => r.node.name.toLowerCase().includes(q.toLowerCase())).reduce((a, r) => a + (r.depth > 0 ? r.node.self : 0), 0) : 0;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Highlight frames…" className="w-60" />
        <Toggle checked={icicle} onChange={setIcicle} label="Icicle (top-down)" />
        {path.length > 0 && <Button size="sm" onClick={() => setPath([])}>Reset zoom</Button>}
        {q && <span className="text-[12px] text-muted">{total ? ((matched / total) * 100).toFixed(1) : 0}% self time matches</span>}
        <span className="ml-auto text-[12px] text-faint">Click a frame to zoom · {total.toLocaleString()} samples</span>
      </div>
      {err && <Status kind="error">{err}</Status>}
      {path.length > 0 && <p className="font-mono text-[11.5px] text-muted">all › {path.map((p, i) => <button key={i} className="hover:text-accent" onClick={() => setPath(path.slice(0, i + 1))}>{p} › </button>)}</p>}
      <div className="overflow-hidden rounded-xl border border-border bg-surface p-2">
        {ordered.map((row, i) => (
          <div key={i} className="relative h-[22px]">
            {row.filter((r) => r.w > 0.002).map((r) => {
              const h = hue(r.node.name);
              const dim = q && !r.node.name.toLowerCase().includes(q.toLowerCase());
              return (
                <button key={r.trail.join(";") || "root"} title={`${r.node.name}\n${r.node.value.toLocaleString()} samples (${((r.node.value / total) * 100).toFixed(2)}%)\nself ${r.node.self.toLocaleString()}`} onClick={() => setPath(r.depth === 0 ? path.slice(0, -1) : r.trail)}
                  className="absolute top-0 h-[20px] overflow-hidden rounded-[3px] px-1 text-left font-mono text-[11px] whitespace-nowrap text-black/80 transition hover:brightness-110"
                  style={{ left: `${r.x * 100}%`, width: `calc(${r.w * 100}% - 1px)`, background: q && !dim ? "#c084fc" : `hsl(${10 + (h % 45)} ${70 + (h % 20)}% ${dim ? 85 : 60 + (h % 12)}%)`, opacity: dim ? 0.5 : 1 }}>
                  {r.node.name}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-[1fr_340px]">
        <Pane title="Collapsed stacks (perf script | stackcollapse, async-profiler collapsed, py-spy --format raw) or Chrome .cpuprofile"><TextArea value={text} onChange={(e) => { setText(e.target.value); setPath([]); }} rows={8} /></Pane>
        <div className="space-y-3">
          <Pane title="Hottest functions (self time)">
            <ul className="divide-y divide-border text-[12px]">{top.map(([n, v]) => <li key={n} className="flex justify-between gap-2 px-3 py-1.5"><span className="truncate font-mono">{n}</span><span className="text-muted tabular-nums">{((v / total) * 100).toFixed(1)}%</span></li>)}</ul>
          </Pane>
          <FileDrop onFiles={async (f) => { setText(await f[0].text()); setPath([]); }} className="!p-3"><p className="text-[12.5px]">Drop .folded / .txt / .cpuprofile</p></FileDrop>
        </div>
      </div>
    </div>
  );
}
