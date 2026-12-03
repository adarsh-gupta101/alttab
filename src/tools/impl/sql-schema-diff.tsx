"use client";

import { useDeferredValue, useMemo } from "react";
import clsx from "clsx";
import { parseDdl, type Column, type Table } from "@/lib/sqlDdl";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, Pane, Status } from "@/components/ui/kit";

const A = `CREATE TABLE users (
  id BIGINT PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  name VARCHAR(100),
  created_at TIMESTAMP DEFAULT now()
);
CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  user_id BIGINT REFERENCES users(id),
  token TEXT NOT NULL
);
CREATE INDEX idx_users_email ON users(email);`;
const B = `CREATE TABLE users (
  id BIGINT PRIMARY KEY,
  email VARCHAR(320) NOT NULL UNIQUE,
  full_name VARCHAR(100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE orders (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  total NUMERIC(10,2) NOT NULL
);
CREATE INDEX idx_orders_user ON orders(user_id);`;

interface Change {
  kind: "add" | "drop" | "alter";
  table: string;
  what: string;
  sql: string;
}

const colDef = (c: Column) => `${c.name} ${c.type}${c.nullable ? "" : " NOT NULL"}${c.unique && !c.pk ? " UNIQUE" : ""}${c.default ? ` DEFAULT ${c.default}` : ""}${c.references ? ` REFERENCES ${c.references.table}(${c.references.column})` : ""}`;

function diff(a: Table[], b: Table[]): Change[] {
  const out: Change[] = [];
  const byName = (ts: Table[]) => new Map(ts.map((t) => [t.name.toLowerCase(), t]));
  const ma = byName(a);
  const mb = byName(b);
  for (const [k, t] of mb) {
    if (!ma.has(k)) out.push({ kind: "add", table: t.name, what: `New table (${t.columns.length} columns)`, sql: `CREATE TABLE ${t.name} (\n${t.columns.map((c) => "  " + colDef(c) + (c.pk && t.primaryKey.length === 1 ? " PRIMARY KEY" : "")).join(",\n")}${t.primaryKey.length > 1 ? `,\n  PRIMARY KEY (${t.primaryKey.join(", ")})` : ""}\n);` });
  }
  for (const [k, t] of ma) {
    if (!mb.has(k)) out.push({ kind: "drop", table: t.name, what: "Table removed", sql: `DROP TABLE ${t.name};` });
  }
  for (const [k, ta] of ma) {
    const tb = mb.get(k);
    if (!tb) continue;
    const ca = new Map(ta.columns.map((c) => [c.name.toLowerCase(), c]));
    const cb = new Map(tb.columns.map((c) => [c.name.toLowerCase(), c]));
    for (const [ck, c] of cb) if (!ca.has(ck)) out.push({ kind: "add", table: tb.name, what: `Column ${c.name} added`, sql: `ALTER TABLE ${tb.name} ADD COLUMN ${colDef(c)};` });
    for (const [ck, c] of ca) if (!cb.has(ck)) out.push({ kind: "drop", table: ta.name, what: `Column ${c.name} removed`, sql: `ALTER TABLE ${ta.name} DROP COLUMN ${c.name};` });
    for (const [ck, c1] of ca) {
      const c2 = cb.get(ck);
      if (!c2) continue;
      if (c1.type.toLowerCase().replace(/\s/g, "") !== c2.type.toLowerCase().replace(/\s/g, "")) out.push({ kind: "alter", table: tb.name, what: `${c2.name}: type ${c1.type} → ${c2.type}`, sql: `ALTER TABLE ${tb.name} ALTER COLUMN ${c2.name} TYPE ${c2.type};` });
      if (c1.nullable !== c2.nullable) out.push({ kind: "alter", table: tb.name, what: `${c2.name}: ${c2.nullable ? "now nullable" : "now NOT NULL"}`, sql: `ALTER TABLE ${tb.name} ALTER COLUMN ${c2.name} ${c2.nullable ? "DROP" : "SET"} NOT NULL;` });
      if ((c1.default ?? "") !== (c2.default ?? "")) out.push({ kind: "alter", table: tb.name, what: `${c2.name}: default ${c1.default ?? "none"} → ${c2.default ?? "none"}`, sql: c2.default ? `ALTER TABLE ${tb.name} ALTER COLUMN ${c2.name} SET DEFAULT ${c2.default};` : `ALTER TABLE ${tb.name} ALTER COLUMN ${c2.name} DROP DEFAULT;` });
      if (c1.unique !== c2.unique && !c2.pk) out.push({ kind: "alter", table: tb.name, what: `${c2.name}: ${c2.unique ? "unique constraint added" : "unique constraint removed"}`, sql: c2.unique ? `ALTER TABLE ${tb.name} ADD CONSTRAINT ${tb.name}_${c2.name}_key UNIQUE (${c2.name});` : `ALTER TABLE ${tb.name} DROP CONSTRAINT ${tb.name}_${c2.name}_key;` });
    }
    if (ta.primaryKey.join() !== tb.primaryKey.join()) out.push({ kind: "alter", table: tb.name, what: `Primary key (${ta.primaryKey.join(", ")}) → (${tb.primaryKey.join(", ")})`, sql: `ALTER TABLE ${tb.name} DROP CONSTRAINT ${tb.name}_pkey;\nALTER TABLE ${tb.name} ADD PRIMARY KEY (${tb.primaryKey.join(", ")});` });
    const ix = (t: Table) => new Map(t.indexes.map((i) => [`${i.unique}:${i.columns.join(",")}`, i]));
    const ia = ix(ta);
    const ib = ix(tb);
    for (const [k2, i] of ib) if (!ia.has(k2)) out.push({ kind: "add", table: tb.name, what: `${i.unique ? "Unique index" : "Index"} on (${i.columns.join(", ")})`, sql: `CREATE ${i.unique ? "UNIQUE " : ""}INDEX ${i.name ?? `idx_${tb.name}_${i.columns.join("_")}`} ON ${tb.name} (${i.columns.join(", ")});` });
    for (const [k2, i] of ia) if (!ib.has(k2)) out.push({ kind: "drop", table: ta.name, what: `Index on (${i.columns.join(", ")}) removed`, sql: `DROP INDEX ${i.name ?? `idx_${ta.name}_${i.columns.join("_")}`};` });
  }
  // indexes for brand-new tables
  for (const [k, t] of mb) if (!ma.has(k)) for (const i of t.indexes) out.push({ kind: "add", table: t.name, what: `Index on (${i.columns.join(", ")})`, sql: `CREATE ${i.unique ? "UNIQUE " : ""}INDEX ${i.name ?? `idx_${t.name}_${i.columns.join("_")}`} ON ${t.name} (${i.columns.join(", ")});` });
  return out;
}

export default function SqlSchemaDiff() {
  const [a, setA] = usePref("schemadiff:a", A);
  const [b, setB] = usePref("schemadiff:b", B);
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);
  const res = useMemo(() => {
    try {
      return { changes: diff(parseDdl(da), parseDdl(db)) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [da, db]);
  const migration = res.changes ? `-- Migration: old → new schema (review before running)\nBEGIN;\n\n${res.changes.filter((c) => c.kind !== "drop").concat(res.changes.filter((c) => c.kind === "drop")).map((c) => c.sql).join("\n")}\n\nCOMMIT;\n` : "";
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Old schema" bodyClassName="h-[300px] overflow-auto"><CodeEditor value={a} onChange={setA} lang="sql" minHeight="300px" /></Pane>
        <Pane title="New schema" bodyClassName="h-[300px] overflow-auto"><CodeEditor value={b} onChange={setB} lang="sql" minHeight="300px" /></Pane>
      </div>
      {res.error && <Status kind="error">{res.error}</Status>}
      {res.changes && res.changes.length === 0 && <Status kind="ok">The schemas are identical.</Status>}
      {res.changes && res.changes.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Pane title={`${res.changes.length} difference${res.changes.length > 1 ? "s" : ""}`}>
            <ul className="divide-y divide-border">
              {res.changes.map((c, i) => (
                <li key={i} className="flex items-baseline gap-2 px-3.5 py-2 text-[13px]">
                  <span className={clsx("w-12 shrink-0 rounded px-1.5 py-0.5 text-center text-[10.5px] font-semibold uppercase", c.kind === "add" ? "bg-ok/15 text-ok" : c.kind === "drop" ? "bg-bad/15 text-bad" : "bg-warn/15 text-warn")}>{c.kind}</span>
                  <span className="font-mono text-[12px] text-accent">{c.table}</span>
                  <span>{c.what}</span>
                </li>
              ))}
            </ul>
          </Pane>
          <Pane title="Migration SQL (PostgreSQL syntax)" actions={<CopyButton text={migration} />}>
            <CodeEditor value={migration} readOnly lang="sql" minHeight="0" />
          </Pane>
        </div>
      )}
    </div>
  );
}
