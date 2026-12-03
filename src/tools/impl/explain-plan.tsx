"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { Pane, Status, TextArea } from "@/components/ui/kit";

interface PNode {
  label: string;
  detail: string;
  cost?: number;
  rows?: number;
  actualRows?: number;
  time?: number;
  self?: number;
  loops?: number;
  extra: [string, string][];
  children: PNode[];
}

const PG_SAMPLE = `Sort  (cost=1245.32..1247.82 rows=1000 width=48) (actual time=38.112..38.201 rows=982 loops=1)
  Sort Key: (sum(o.total)) DESC
  Sort Method: quicksort  Memory: 102kB
  ->  HashAggregate  (cost=1180.50..1195.50 rows=1000 width=48) (actual time=37.010..37.640 rows=982 loops=1)
        Group Key: c.id
        ->  Hash Join  (cost=34.50..1080.50 rows=20000 width=24) (actual time=0.512..30.880 rows=19876 loops=1)
              Hash Cond: (o.customer_id = c.id)
              ->  Seq Scan on orders o  (cost=0.00..980.00 rows=20000 width=16) (actual time=0.010..18.420 rows=20000 loops=1)
                    Filter: (status = 'paid'::text)
                    Rows Removed by Filter: 30000
              ->  Hash  (cost=22.00..22.00 rows=1000 width=16) (actual time=0.480..0.481 rows=1000 loops=1)
                    Buckets: 1024  Batches: 1  Memory Usage: 55kB
                    ->  Index Scan using customers_pkey on customers c  (cost=0.28..22.00 rows=1000 width=16) (actual time=0.008..0.270 rows=1000 loops=1)
Planning Time: 0.412 ms
Execution Time: 38.402 ms`;

const ORA_SAMPLE = `---------------------------------------------------------------------------------------
| Id  | Operation                     | Name           | Rows  | Bytes | Cost (%CPU)| Time     |
---------------------------------------------------------------------------------------
|   0 | SELECT STATEMENT              |                |  1000 | 48000 |   245   (3)| 00:00:01 |
|   1 |  SORT ORDER BY                |                |  1000 | 48000 |   245   (3)| 00:00:01 |
|   2 |   HASH GROUP BY               |                |  1000 | 48000 |   240   (2)| 00:00:01 |
|*  3 |    HASH JOIN                  |                | 20000 |   937K|   230   (1)| 00:00:01 |
|   4 |     INDEX FAST FULL SCAN      | CUSTOMERS_PK   |  1000 |  8000 |     3   (0)| 00:00:01 |
|*  5 |     TABLE ACCESS FULL         | ORDERS         | 20000 |   781K|   226   (1)| 00:00:01 |
---------------------------------------------------------------------------------------

Predicate Information (identified by operation id):
---------------------------------------------------
   3 - access("O"."CUSTOMER_ID"="C"."ID")
   5 - filter("O"."STATUS"='paid')`;

/* eslint-disable @typescript-eslint/no-explicit-any */
function fromPgJson(j: any): PNode {
  const p = Array.isArray(j) ? j[0].Plan : j.Plan ?? j;
  const conv = (n: any): PNode => ({
    label: n["Node Type"] + (n["Join Type"] ? ` (${n["Join Type"]})` : ""),
    detail: [n["Relation Name"] && `on ${n["Relation Name"]}${n.Alias && n.Alias !== n["Relation Name"] ? ` ${n.Alias}` : ""}`, n["Index Name"] && `using ${n["Index Name"]}`].filter(Boolean).join(" "),
    cost: n["Total Cost"], rows: n["Plan Rows"], actualRows: n["Actual Rows"], time: n["Actual Total Time"], loops: n["Actual Loops"],
    extra: Object.entries(n).filter(([k, v]) => /Cond|Filter|Key|Removed|Sort Method|Buffers|Hash/.test(k) && typeof v !== "object").map(([k, v]) => [k, String(v)]),
    children: (n.Plans ?? []).map(conv),
  });
  return conv(p);
}

function fromPgText(text: string): PNode {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim() && !/^(QUERY PLAN|-+)$/.test(l.trim()));
  const root: PNode = { label: "Plan", detail: "", extra: [], children: [] };
  const stack: { indent: number; node: PNode }[] = [{ indent: -1, node: root }];
  let last: PNode = root;
  for (const raw of lines) {
    const m = raw.match(/^(\s*)(->\s+)?(.+?)\s+\(cost=([\d.]+)\.\.([\d.]+) rows=(\d+) width=\d+\)(?:\s+\(actual time=([\d.]+)\.\.([\d.]+) rows=(\d+) loops=(\d+)\))?/);
    if (m) {
      const indent = m[1].length + (m[2] ? 0 : 0);
      const [label, ...rest] = m[3].split(/ (?=on |using )/);
      const node: PNode = { label: label.trim(), detail: rest.join(" "), cost: +m[5], rows: +m[6], time: m[8] ? +m[8] : undefined, actualRows: m[9] ? +m[9] : undefined, loops: m[10] ? +m[10] : undefined, extra: [], children: [] };
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      stack[stack.length - 1].node.children.push(node);
      stack.push({ indent, node });
      last = node;
    } else {
      const kv = raw.trim().match(/^([\w ]+):\s*(.*)$/);
      if (kv) last.extra.push([kv[1], kv[2]]);
    }
  }
  return root.children.length === 1 ? root.children[0] : root;
}

function fromOracle(text: string): PNode {
  const rows = text.split("\n").filter((l) => /^\|\*?\s*\d+\s*\|/.test(l));
  const preds = new Map<number, string[]>();
  for (const m of text.matchAll(/^\s*(\d+)\s*-\s*(access|filter)\((.*)\)\s*$/gm)) preds.set(+m[1], [...(preds.get(+m[1]) ?? []), `${m[2]}: ${m[3]}`]);
  const root: PNode = { label: "Plan", detail: "", extra: [], children: [] };
  const stack: { indent: number; node: PNode }[] = [{ indent: -1, node: root }];
  for (const r of rows) {
    const cells = r.split("|").slice(1, -1);
    const id = parseInt(cells[0].replace("*", ""));
    const op = cells[1];
    const indent = op.length - op.trimStart().length;
    const rowsStr = (cells[3] ?? "").trim();
    const node: PNode = { label: op.trim(), detail: (cells[2] ?? "").trim(), rows: rowsStr ? parseFloat(rowsStr) * (/K$/.test(rowsStr) ? 1e3 : /M$/.test(rowsStr) ? 1e6 : 1) : undefined, cost: parseFloat((cells[5] ?? "").trim()) || undefined, extra: (preds.get(id) ?? []).map((p) => ["Predicate", p] as [string, string]), children: [] };
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    stack[stack.length - 1].node.children.push(node);
    stack.push({ indent, node });
  }
  return root.children.length === 1 ? root.children[0] : root;
}

function selfTimes(n: PNode) {
  n.children.forEach(selfTimes);
  if (n.time !== undefined) n.self = Math.max(0, n.time * (n.loops ?? 1) - n.children.reduce((s, c) => s + (c.time ?? 0) * (c.loops ?? 1), 0));
}

function warnings(n: PNode, out: string[] = []) {
  if (/Seq Scan|TABLE ACCESS FULL/i.test(n.label) && (n.rows ?? 0) > 10000) out.push(`Full scan of ${n.detail || "a table"} over ${n.rows?.toLocaleString()} rows. Consider an index on the filtered columns.`);
  if (n.actualRows !== undefined && n.rows && (n.actualRows / n.rows > 10 || n.rows / Math.max(1, n.actualRows) > 10)) out.push(`${n.label}: estimated ${n.rows.toLocaleString()} rows but got ${n.actualRows.toLocaleString()}. Statistics may be stale (ANALYZE).`);
  const removed = n.extra.find(([k]) => k === "Rows Removed by Filter");
  if (removed && +removed[1] > (n.actualRows ?? 0) * 2) out.push(`${n.label} ${n.detail}: filter discards ${(+removed[1]).toLocaleString()} rows; an index or partial index could help.`);
  if (/Nested Loop/.test(n.label) && (n.rows ?? 0) > 100000) out.push("Nested Loop over many rows: a hash or merge join might be cheaper.");
  if (n.extra.some(([k, v]) => k === "Sort Method" && /external/.test(v))) out.push("Sort spilled to disk; raise work_mem for this query.");
  n.children.forEach((c) => warnings(c, out));
  return out;
}

function Node({ n, max, depth }: { n: PNode; max: number; depth: number }) {
  const [open, setOpen] = useState(true);
  const weight = n.self !== undefined ? n.self / max : (n.cost ?? 0) / max;
  return (
    <div style={{ marginLeft: depth ? 18 : 0 }} className={clsx(depth && "border-l border-border pl-3")}>
      <div className="my-1.5 rounded-lg border border-border bg-surface p-2.5 shadow-card">
        <button onClick={() => setOpen(!open)} className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-left">
          {n.children.length > 0 && <ChevronRight className={clsx("h-3.5 w-3.5 text-faint transition-transform", open && "rotate-90")} />}
          <span className={clsx("font-semibold", /Seq Scan|FULL/i.test(n.label) ? "text-warn" : /Index/i.test(n.label) ? "text-ok" : "")}>{n.label}</span>
          <span className="min-w-0 truncate font-mono text-[12px] text-muted">{n.detail}</span>
          <span className="ml-auto flex shrink-0 flex-wrap gap-x-3 text-[11.5px] text-faint tabular-nums">
            {n.cost !== undefined && <span>cost {n.cost.toLocaleString()}</span>}
            {n.rows !== undefined && <span>est {n.rows.toLocaleString()}</span>}
            {n.actualRows !== undefined && <span className="text-fg">rows {n.actualRows.toLocaleString()}{n.loops && n.loops > 1 ? ` ×${n.loops}` : ""}</span>}
            {n.self !== undefined && <span className={weight > 0.4 ? "font-semibold text-bad" : ""}>{n.self.toFixed(2)} ms self</span>}
          </span>
        </button>
        <div className="mt-1.5 h-1 overflow-hidden rounded bg-surface-3"><div className={clsx("h-full", weight > 0.4 ? "bg-bad" : weight > 0.15 ? "bg-warn" : "bg-accent")} style={{ width: `${Math.max(1, weight * 100)}%` }} /></div>
        {n.extra.length > 0 && <div className="mt-1.5 space-y-0.5 font-mono text-[11.5px] text-muted">{n.extra.map(([k, v], i) => <div key={i}><span className="text-faint">{k}:</span> {v}</div>)}</div>}
      </div>
      {open && n.children.map((c, i) => <Node key={i} n={c} max={max} depth={depth + 1} />)}
    </div>
  );
}

export default function ExplainPlan({ preset }: ToolProps) {
  const db = (preset?.db as string) ?? "postgres";
  const [text, setText] = usePref(`explain:${db}`, db === "oracle" ? ORA_SAMPLE : PG_SAMPLE);
  const res = useMemo(() => {
    try {
      const t = text.trim();
      const root = db === "oracle" ? fromOracle(t) : t.startsWith("[") || t.startsWith("{") ? fromPgJson(JSON.parse(t)) : fromPgText(t);
      selfTimes(root);
      const all: PNode[] = [];
      const walk = (n: PNode) => { all.push(n); n.children.forEach(walk); };
      walk(root);
      const max = Math.max(...all.map((n) => n.self ?? n.cost ?? 0), 1);
      const exec = t.match(/Execution Time: ([\d.]+) ms/)?.[1];
      return { root, max, warn: warnings(root), exec, count: all.length };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [text, db]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="space-y-2">
        <Pane title={db === "oracle" ? "DBMS_XPLAN output" : "EXPLAIN (ANALYZE) output: text or JSON"}><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={24} className="text-[11.5px] whitespace-pre" wrap="off" /></Pane>
        <p className="text-xs text-faint">{db === "oracle" ? "Run: SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY_CURSOR(format => 'ALLSTATS LAST'));" : "Run: EXPLAIN (ANALYZE, BUFFERS) SELECT …  or add FORMAT JSON."}</p>
      </div>
      <div className="space-y-3">
        {res.error && <Status kind="error">{res.error}</Status>}
        {res.root && (
          <>
            {res.exec && <Status kind="info">Execution time {res.exec} ms · {res.count} plan nodes · bars show {res.root.self !== undefined ? "self time" : "cost"}</Status>}
            {res.warn!.map((w) => <Status key={w} kind="error">{w}</Status>)}
            <Node n={res.root} max={res.max!} depth={0} />
          </>
        )}
      </div>
    </div>
  );
}
