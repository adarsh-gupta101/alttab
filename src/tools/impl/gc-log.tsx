"use client";

import { useDeferredValue, useMemo } from "react";
import { usePref } from "@/lib/storage";
import { BarList, LineChart, Stat, countBy } from "@/components/ui/Charts";
import { DataTable } from "@/components/ui/DataTable";
import { FileDrop, Pane, Status, TextArea } from "@/components/ui/kit";

type Ev = { t: number; kind: string; cause: string; before: number; after: number; total: number; pause: number };

const SAMPLE = `[0.012s][info][gc] Using G1
[1.204s][info][gc] GC(0) Pause Young (Normal) (G1 Evacuation Pause) 24M->4M(256M) 3.412ms
[2.871s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 52M->9M(256M) 5.021ms
[4.330s][info][gc] GC(2) Pause Young (Normal) (G1 Evacuation Pause) 81M->14M(256M) 6.880ms
[6.102s][info][gc] GC(3) Pause Young (Concurrent Start) (G1 Humongous Allocation) 120M->22M(256M) 9.114ms
[6.115s][info][gc] GC(4) Concurrent Mark Cycle 41.226ms
[8.450s][info][gc] GC(5) Pause Young (Normal) (G1 Evacuation Pause) 150M->31M(256M) 8.004ms
[10.92s][info][gc] GC(6) Pause Young (Prepare Mixed) (G1 Evacuation Pause) 182M->44M(256M) 11.20ms
[11.33s][info][gc] GC(7) Pause Young (Mixed) (G1 Evacuation Pause) 70M->38M(256M) 7.551ms
[14.05s][info][gc] GC(8) Pause Young (Normal) (G1 Evacuation Pause) 201M->52M(512M) 12.93ms
[17.60s][info][gc] GC(9) Pause Full (G1 Compaction Pause) 480M->120M(512M) 412.8ms
[19.21s][info][gc] GC(10) Pause Young (Normal) (G1 Evacuation Pause) 260M->128M(512M) 14.02ms
[21.75s][info][gc] GC(11) Pause Young (Normal) (G1 Evacuation Pause) 300M->131M(512M) 13.44ms`;

const toMB = (n: number, u: string) => (u === "K" ? n / 1024 : u === "G" ? n * 1024 : u === "B" ? n / 1048576 : n);

function parse(text: string): Ev[] {
  const out: Ev[] = [];
  for (const line of text.split(/\r?\n/)) {
    // Unified logging (JDK 9+)
    let m = /\[(\d+(?:\.\d+)?)s\].*?GC\(\d+\) (Pause [\w ]+?(?:\([^)]*\))?)(?: \(([^)]*)\))?(?: \(([^)]*)\))? (\d+(?:\.\d+)?)([KMG])->(\d+(?:\.\d+)?)([KMG])\((\d+(?:\.\d+)?)([KMG])\) (\d+(?:\.\d+)?)ms/.exec(line);
    if (m) {
      const base = m[2].replace(/\s*\(.*$/, "").trim();
      const parens = [/\(([^)]*)\)/.exec(m[2])?.[1], m[3], m[4]].filter(Boolean) as string[];
      const phase = parens.find((p) => /^(Normal|Mixed|Concurrent Start|Prepare Mixed|Remark|Cleanup)$/.test(p));
      const cause = parens.filter((p) => p !== phase).pop() ?? "";
      out.push({ t: +m[1], kind: phase && phase !== "Normal" ? `${base} (${phase})` : base, cause, before: toMB(+m[5], m[6]), after: toMB(+m[7], m[8]), total: toMB(+m[9], m[10]), pause: +m[11] });
      continue;
    }
    // Legacy -XX:+PrintGCDetails / PrintGCTimeStamps
    m = /(?:(\d+\.\d+): )?\[(Full GC|GC)\s*(?:\(([^)]*)\))?.*?(\d+)K->(\d+)K\((\d+)K\),? (\d+\.\d+) secs\]/.exec(line);
    if (m) {
      out.push({ t: m[1] ? +m[1] : out.length, kind: m[2] === "Full GC" ? "Pause Full" : "Pause Young", cause: m[3] ?? "", before: +m[4] / 1024, after: +m[5] / 1024, total: +m[6] / 1024, pause: +m[7] * 1000 });
    }
  }
  return out;
}

const fmtMs = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(2)} s` : `${n.toFixed(1)} ms`);

export default function GcLog() {
  const [text, setText] = usePref("gclog:text", SAMPLE);
  const d = useDeferredValue(text);
  const evs = useMemo(() => parse(d), [d]);
  const s = useMemo(() => {
    if (!evs.length) return null;
    const pauses = evs.map((e) => e.pause).sort((a, b) => a - b);
    const total = pauses.reduce((a, b) => a + b, 0);
    const span = (evs[evs.length - 1].t - evs[0].t) || 1;
    const pct = (p: number) => pauses[Math.min(pauses.length - 1, Math.floor(p * pauses.length))];
    const reclaimed = evs.reduce((a, e) => a + Math.max(0, e.before - e.after), 0);
    return { total, max: pauses[pauses.length - 1], avg: total / pauses.length, p95: pct(0.95), p99: pct(0.99), throughput: Math.max(0, 100 - (total / 1000 / span) * 100), full: evs.filter((e) => /Full/.test(e.kind)).length, reclaimed, rate: reclaimed / span };
  }, [evs]);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-[1fr_300px]">
        <Pane title="GC log (JDK 9+ unified -Xlog:gc, or legacy PrintGCDetails)"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={8} /></Pane>
        <FileDrop onFiles={async (f) => setText(await f[0].text())}><p className="text-sm">Drop gc.log</p></FileDrop>
      </div>
      {!s ? <Status kind="error">No GC pause events recognised.</Status> : (
        <>
          {s.full > 0 && <Status kind="error">{s.full} Full GC pause{s.full > 1 ? "s" : ""} found. These stop the whole application; check heap sizing, humongous allocations or a memory leak.</Status>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
            <Stat label="GC events" value={evs.length} />
            <Stat label="Throughput" value={`${s.throughput.toFixed(2)}%`} sub="time not in GC" />
            <Stat label="Total pause" value={fmtMs(s.total)} />
            <Stat label="Avg pause" value={fmtMs(s.avg)} />
            <Stat label="p95 pause" value={fmtMs(s.p95)} />
            <Stat label="p99 pause" value={fmtMs(s.p99)} />
            <Stat label="Max pause" value={fmtMs(s.max)} />
            <Stat label="Alloc / reclaim rate" value={`${s.rate.toFixed(1)} MB/s`} sub={`${s.reclaimed.toFixed(0)} MB reclaimed`} />
          </div>
          <Pane title="Heap (MB) over time (s)"><div className="p-3"><LineChart series={[{ name: "Before GC", color: "#f59e0b", points: evs.map((e) => [e.t, e.before]) }, { name: "After GC", color: "#6366f1", points: evs.map((e) => [e.t, e.after]) }, { name: "Committed", color: "#94a3b8", points: evs.map((e) => [e.t, e.total]) }]} xFormat={(x) => `${x.toFixed(1)}s`} /></div></Pane>
          <div className="grid gap-4 lg:grid-cols-2">
            <Pane title="Pause duration (ms)"><div className="p-3"><LineChart series={[{ name: "Pause", color: "#ef4444", points: evs.map((e) => [e.t, e.pause]), dots: true }]} xFormat={(x) => `${x.toFixed(1)}s`} yFormat={(y) => y.toFixed(0)} /></div></Pane>
            <Pane title="Pauses by type / cause"><BarList items={[...countBy(evs, (e) => e.kind), ...countBy(evs, (e) => e.cause || undefined).map(([k, v]) => [`cause: ${k}`, v] as [string, number])]} /></Pane>
          </div>
          <DataTable columns={["time (s)", "type", "cause", "before MB", "after MB", "heap MB", "pause ms"]} rows={evs.map((e) => [e.t, e.kind, e.cause, +e.before.toFixed(1), +e.after.toFixed(1), +e.total.toFixed(1), e.pause])} height={320} />
        </>
      )}
    </div>
  );
}
