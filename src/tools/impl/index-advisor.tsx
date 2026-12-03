"use client";

import { useMemo } from "react";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Status, TextArea } from "@/components/ui/kit";

const SAMPLE = `SELECT o.id, o.total, c.name
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'paid'
  AND o.created_at >= '2026-11-01'
  AND lower(c.email) = 'ada@example.com'
ORDER BY o.created_at DESC
LIMIT 50;`;

interface Use { table: string; col: string; kind: "eq" | "range" | "join" | "order" | "group" | "func" | "like-prefix" | "like-any" | "in" }

function analyse(sql: string) {
  const s = sql.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
  const aliases = new Map<string, string>();
  for (const m of s.matchAll(/\b(?:from|join)\s+([\w."]+)(?:\s+(?:as\s+)?(\w+))?/gi)) {
    const t = m[1].replace(/"/g, "");
    if (m[2] && !/^(on|where|join|left|right|inner|outer|group|order|limit|using)$/i.test(m[2])) aliases.set(m[2], t);
    aliases.set(t, t);
  }
  const tables = Array.from(new Set(aliases.values()));
  const resolve = (ref: string): [string, string] => {
    const [a, c] = ref.includes(".") ? ref.split(".") : [tables.length === 1 ? tables[0] : "?", ref];
    return [aliases.get(a) ?? a, c];
  };
  const uses: Use[] = [];
  const where = s.match(/\bwhere\b(.*?)(\bgroup by\b|\border by\b|\blimit\b|\bhaving\b|;|$)/i)?.[1] ?? "";
  const col = String.raw`((?:\w+\.)?\w+)`;
  for (const m of where.matchAll(new RegExp(`${col}\\s*=\\s*(?:'[^']*'|\\d+|\\?|\\$\\d+|:\\w+)`, "gi"))) uses.push({ ...rt(resolve(m[1])), kind: "eq" });
  for (const m of where.matchAll(new RegExp(`${col}\\s+in\\s*\\(`, "gi"))) uses.push({ ...rt(resolve(m[1])), kind: "in" });
  for (const m of where.matchAll(new RegExp(`${col}\\s*(?:>=|<=|>|<|between)\\s*`, "gi"))) uses.push({ ...rt(resolve(m[1])), kind: "range" });
  for (const m of where.matchAll(new RegExp(`${col}\\s+like\\s+'([^']*)'`, "gi"))) uses.push({ ...rt(resolve(m[1])), kind: m[2].startsWith("%") ? "like-any" : "like-prefix" });
  for (const m of where.matchAll(/\b(lower|upper|date|trim|coalesce|cast)\s*\(\s*((?:\w+\.)?\w+)/gi)) uses.push({ ...rt(resolve(m[2])), kind: "func" });
  for (const m of s.matchAll(new RegExp(`\\bon\\s+${col}\\s*=\\s*${col}`, "gi"))) { uses.push({ ...rt(resolve(m[1])), kind: "join" }); uses.push({ ...rt(resolve(m[2])), kind: "join" }); }
  const order = s.match(/\border by\b(.*?)(\blimit\b|;|$)/i)?.[1];
  order?.split(",").forEach((p) => { const r = p.trim().split(/\s+/)[0]; if (/^[\w.]+$/.test(r)) uses.push({ ...rt(resolve(r)), kind: "order" }); });
  const group = s.match(/\bgroup by\b(.*?)(\border by\b|\bhaving\b|\blimit\b|;|$)/i)?.[1];
  group?.split(",").forEach((p) => { const r = p.trim(); if (/^[\w.]+$/.test(r)) uses.push({ ...rt(resolve(r)), kind: "group" }); });

  const recs: { table: string; cols: string[]; why: string; sql: string }[] = [];
  const warns: string[] = [];
  for (const t of tables) {
    const u = uses.filter((x) => x.table === t);
    const eq = Array.from(new Set(u.filter((x) => x.kind === "eq" || x.kind === "in").map((x) => x.col)));
    const range = Array.from(new Set(u.filter((x) => x.kind === "range" || x.kind === "like-prefix").map((x) => x.col))).filter((c) => !eq.includes(c));
    const ord = u.filter((x) => x.kind === "order").map((x) => x.col).filter((c) => !eq.includes(c));
    const joins = u.filter((x) => x.kind === "join").map((x) => x.col);
    const cols = [...eq, ...(range.length ? [range[0]] : ord.length ? [ord[0]] : [])];
    if (cols.length) recs.push({ table: t, cols, why: `Equality columns first (${eq.join(", ") || "none"}), then ${range.length ? `the range column ${range[0]}` : ord.length ? `the sort column ${ord[0]} so the ORDER BY can use the index` : "nothing else"}.`, sql: `CREATE INDEX idx_${t.replace(/\W/g, "_")}_${cols.join("_")} ON ${t} (${cols.map((c) => (ord.includes(c) && /desc/i.test(order ?? "") ? `${c} DESC` : c)).join(", ")});` });
    for (const j of joins) if (!/^id$/i.test(j) && !cols.includes(j)) recs.push({ table: t, cols: [j], why: `Join column ${t}.${j}: foreign keys are not indexed automatically in Postgres/MySQL (InnoDB does index FKs).`, sql: `CREATE INDEX idx_${t.replace(/\W/g, "_")}_${j} ON ${t} (${j});` });
    for (const f of u.filter((x) => x.kind === "func")) warns.push(`A function wraps ${t}.${f.col}, so a plain index on it can't be used. Create an expression index, e.g. CREATE INDEX ON ${t} (lower(${f.col}));`);
    for (const l of u.filter((x) => x.kind === "like-any")) warns.push(`LIKE '%…' on ${t}.${l.col} can't use a B-tree index. Consider a trigram (pg_trgm GIN) or full-text index.`);
  }
  if (/select\s+\*/i.test(s)) warns.push("SELECT * prevents index-only scans; list the columns you need.");
  if (/\bor\b/i.test(where)) warns.push("OR conditions across different columns often prevent index use; consider UNION ALL of two indexed queries.");
  if (/offset\s+\d{4,}/i.test(s)) warns.push("Large OFFSET scans and throws away rows; use keyset pagination (WHERE created_at < :last).");
  return { tables, recs, warns };
}
function rt([table, col]: [string, string]) {
  return { table, col };
}

export default function IndexAdvisor() {
  const [sql, setSql] = usePref("idxadv:sql", SAMPLE);
  const r = useMemo(() => analyse(sql), [sql]);
  const all = r.recs.map((x) => x.sql).join("\n");
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <Pane title="Query"><TextArea value={sql} onChange={(e) => setSql(e.target.value)} rows={16} /></Pane>
        <p className="text-xs text-faint">Heuristic advice based on the query text alone. Always confirm with EXPLAIN on real data: small tables and low-selectivity columns don&apos;t benefit from indexes.</p>
      </div>
      <div className="space-y-3">
        {r.recs.length === 0 && <Status kind="info">No WHERE, JOIN or ORDER BY columns found to index.</Status>}
        {r.recs.length > 0 && (
          <Pane title="Suggested indexes" actions={<CopyButton text={all} label="Copy all" />}>
            <ul className="divide-y divide-border">
              {r.recs.map((x, i) => (
                <li key={i} className="space-y-1 p-3.5">
                  <code className="block font-mono text-[12.5px] text-accent">{x.sql}</code>
                  <p className="text-[12.5px] text-muted">{x.why}</p>
                </li>
              ))}
            </ul>
          </Pane>
        )}
        {r.warns.map((w) => <Status key={w} kind="error">{w}</Status>)}
      </div>
    </div>
  );
}
