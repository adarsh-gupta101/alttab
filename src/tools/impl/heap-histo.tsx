"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { usePref } from "@/lib/storage";
import { BarList, Stat } from "@/components/ui/Charts";
import { DataTable } from "@/components/ui/DataTable";
import { FileDrop, Pane, Status, TextArea, TextInput, formatBytes } from "@/components/ui/kit";

const SAMPLE = ` num     #instances         #bytes  class name (module)
-------------------------------------------------------
   1:        812345       98123456  [B (java.base@17.0.9)
   2:        790112       18962688  java.lang.String (java.base@17.0.9)
   3:        210044       16803520  java.util.HashMap$Node (java.base@17.0.9)
   4:         58120       12345680  [Ljava.util.HashMap$Node; (java.base@17.0.9)
   5:        240001        9600040  com.acme.cache.CacheEntry
   6:        120330        7701120  [Ljava.lang.Object; (java.base@17.0.9)
   7:         90021        5761344  java.util.concurrent.ConcurrentHashMap$Node (java.base@17.0.9)
   8:        180000        4320000  java.lang.Long (java.base@17.0.9)
   9:         40112        3529856  java.lang.reflect.Method (java.base@17.0.9)
  10:         60000        2880000  com.acme.model.Order
  11:         31000        1984000  [I (java.base@17.0.9)
  12:         12000         960000  com.acme.model.Customer
  13:          4100         590400  java.lang.Class (java.base@17.0.9)
  14:          8000         384000  [C (java.base@17.0.9)
Total       2616219      183942144`;

const PRIM: Record<string, string> = { B: "byte", C: "char", D: "double", F: "float", I: "int", J: "long", S: "short", Z: "boolean" };
export function prettyClass(n: string) {
  const m = /^(\[+)(?:L(.+);|([BCDFIJSZ]))$/.exec(n);
  if (!m) return n;
  return (m[2] ?? PRIM[m[3]]) + "[]".repeat(m[1].length);
}

export default function HeapHisto() {
  const [text, setText] = usePref("heaphisto:text", SAMPLE);
  const [q, setQ] = useState("");
  const d = useDeferredValue(text);
  const rows = useMemo(() => {
    const out: { cls: string; inst: number; bytes: number; mod: string }[] = [];
    for (const l of d.split(/\r?\n/)) {
      const m = /^\s*\d+:\s+(\d+)\s+(\d+)\s+(\S+)(?:\s+\((.+)\))?/.exec(l);
      if (m) out.push({ inst: +m[1], bytes: +m[2], cls: prettyClass(m[3]), mod: m[4] ?? "" });
    }
    return out;
  }, [d]);
  const total = rows.reduce((a, r) => a + r.bytes, 0);
  const inst = rows.reduce((a, r) => a + r.inst, 0);
  const pkgs = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) { const p = r.cls.replace(/\[\]/g, "").split(".").slice(0, -1).slice(0, 3).join(".") || "(primitive arrays)"; m.set(p, (m.get(p) ?? 0) + r.bytes); }
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const filtered = rows.filter((r) => !q || r.cls.toLowerCase().includes(q.toLowerCase()));
  const own = rows.filter((r) => !/^(java|javax|jdk|sun|com\.sun)\.|^(byte|char|int|long|short|double|float|boolean|java\.lang\.Object)\[\]/.test(r.cls));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-[1fr_300px]">
        <Pane title="jmap -histo / jcmd GC.class_histogram output"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={8} /></Pane>
        <FileDrop onFiles={async (f) => setText(await f[0].text())}><p className="text-sm">Drop histogram file</p></FileDrop>
      </div>
      {!rows.length ? <Status kind="error">No histogram rows recognised.</Status> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Classes" value={rows.length.toLocaleString()} />
            <Stat label="Instances" value={inst.toLocaleString()} />
            <Stat label="Shallow size" value={formatBytes(total)} />
            <Stat label="Top class share" value={`${((rows[0].bytes / total) * 100).toFixed(1)}%`} sub={rows[0].cls} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Pane title="Top classes by bytes"><BarList items={rows.map((r) => [r.cls, r.bytes] as [string, number])} format={formatBytes} max={12} /></Pane>
            <Pane title="By package"><BarList items={pkgs} format={formatBytes} max={12} /></Pane>
            <Pane title="Your application classes (leak suspects)"><BarList items={own.map((r) => [r.cls, r.bytes] as [string, number])} format={formatBytes} max={12} color="#ef4444" /></Pane>
          </div>
          <p className="text-[12px] text-muted">Tip: take two histograms a few minutes apart and compare them with the Text Diff tool; classes that keep growing are leak candidates. Sizes are shallow and exclude referenced objects.</p>
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter classes…" className="w-72" />
          <DataTable columns={["class", "instances", "bytes", "% of heap", "avg bytes", "module"]} rows={filtered.map((r) => [r.cls, r.inst, r.bytes, +((r.bytes / total) * 100).toFixed(2), Math.round(r.bytes / Math.max(1, r.inst)), r.mod])} height={380} />
        </>
      )}
    </div>
  );
}
