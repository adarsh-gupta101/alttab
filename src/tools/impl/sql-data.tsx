"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { flatten, parseJson } from "@/lib/json";
import { inferSqlType, quoteIdent, splitTop, sqlLiteral, unquote } from "@/lib/sqlDdl";
import { NumberInput, Select, TextInput, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Mode = "csv-sql" | "json-sql" | "sql-json";
type Dialect = "postgres" | "mysql" | "sqlite" | "sqlserver" | "oracle";

const CSV = `id,name,email,signup_date,score,active\n1,Ada Lovelace,ada@example.com,2026-01-14,98.5,true\n2,"O'Brien, Pat",pat@example.com,2026-02-01,72,false\n3,Grace Hopper,grace@example.com,2026-03-09,,true`;
const JSON_S = `[
  { "id": 1, "name": "Ada Lovelace", "email": "ada@example.com", "tags": ["admin"], "address": { "city": "London" } },
  { "id": 2, "name": "Alan Turing", "email": "alan@example.com", "tags": [], "address": { "city": "Wilmslow" } }
]`;
const SQL = `INSERT INTO users (id, name, email, active, score) VALUES
  (1, 'Ada Lovelace', 'ada@example.com', TRUE, 98.5),
  (2, 'O''Brien, Pat', 'pat@example.com', FALSE, NULL);
INSERT INTO users (id, name, email, active, score) VALUES (3, 'Grace Hopper', 'grace@example.com', TRUE, 88);`;

function parseValue(v: string): unknown {
  const s = v.trim();
  if (/^null$/i.test(s)) return null;
  if (/^true$/i.test(s)) return true;
  if (/^false$/i.test(s)) return false;
  if (/^'.*'$/s.test(s)) return s.slice(1, -1).replace(/''/g, "'").replace(/\\'/g, "'").replace(/\\n/g, "\n");
  if (/^N'.*'$/s.test(s)) return s.slice(2, -1).replace(/''/g, "'");
  if (/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s)) return Number(s);
  return s;
}

function insertsToJson(sql: string) {
  const rows: Record<string, unknown>[] = [];
  const tables = new Set<string>();
  const re = /insert\s+(?:ignore\s+)?into\s+([`"[\]\w.]+)\s*(?:\(([^)]*)\))?\s*values\s*/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql))) {
    tables.add(unquote(m[1]));
    const cols = m[2] ? splitTop(m[2]).map(unquote) : null;
    let i = re.lastIndex;
    // read tuples until ; or end
    while (i < sql.length) {
      while (/\s|,/.test(sql[i] ?? "")) i++;
      if (sql[i] !== "(") break;
      let depth = 0;
      let q = false;
      const start = i;
      for (; i < sql.length; i++) {
        const c = sql[i];
        if (q) {
          if (c === "'" && sql[i + 1] === "'") i++;
          else if (c === "'") q = false;
          continue;
        }
        if (c === "'") q = true;
        else if (c === "(") depth++;
        else if (c === ")" && --depth === 0) break;
      }
      const vals = splitTop(sql.slice(start + 1, i)).map(parseValue);
      rows.push(Object.fromEntries(vals.map((v, k) => [cols?.[k] ?? `col${k + 1}`, v])));
      i++;
    }
    re.lastIndex = i;
  }
  if (!rows.length) throw new Error("No INSERT … VALUES statements found.");
  return { rows, tables: [...tables] };
}

export default function SqlData({ preset }: ToolProps) {
  const mode = (preset?.mode as Mode) ?? "csv-sql";
  const [dialect, setDialect] = useState<Dialect>("postgres");
  const [table, setTable] = useState(mode === "json-sql" ? "users" : "imported_data");
  const [create, setCreate] = useState(true);
  const [batch, setBatch] = useState(100);
  const [nested, setNested] = useState<"flatten" | "json">("flatten");

  const run = useCallback(
    async (input: string) => {
      if (mode === "sql-json") {
        const { rows, tables } = insertsToJson(input);
        return { output: JSON.stringify(rows, null, 2), note: { kind: "ok" as const, text: `${rows.length} rows from ${tables.join(", ")}` } };
      }
      let rows: Record<string, unknown>[];
      if (mode === "csv-sql") {
        const Papa = (await import("papaparse")).default;
        const r = Papa.parse<Record<string, unknown>>(input.trim(), { header: true, dynamicTyping: true, skipEmptyLines: true });
        rows = r.data;
      } else {
        const d = parseJson(input);
        rows = (Array.isArray(d) ? d : [d]).map((x) => (nested === "flatten" ? flatten(x) : Object.fromEntries(Object.entries(x as object).map(([k, v]) => [k, v]))) as Record<string, unknown>);
      }
      const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
      const safe = (c: string) => quoteIdent(c.replace(/\./g, "_"), dialect);
      const tname = quoteIdent(table || "data", dialect);
      const parts: string[] = [];
      if (create) {
        const defs = cols.map((c) => `  ${safe(c)} ${inferSqlType(rows.map((r) => r[c]), dialect)}${c === "id" ? " PRIMARY KEY" : ""}`);
        parts.push(`CREATE TABLE ${tname} (\n${defs.join(",\n")}\n);`);
      }
      const n = Math.max(1, batch || 1);
      for (let i = 0; i < rows.length; i += n) {
        const chunk = rows.slice(i, i + n);
        const values = chunk.map((r) => `  (${cols.map((c) => sqlLiteral(r[c], dialect)).join(", ")})`);
        if (dialect === "oracle" && chunk.length > 1)
          parts.push(`INSERT ALL\n${chunk.map((r) => `  INTO ${tname} (${cols.map(safe).join(", ")}) VALUES (${cols.map((c) => sqlLiteral(r[c], dialect)).join(", ")})`).join("\n")}\nSELECT 1 FROM DUAL;`);
        else parts.push(`INSERT INTO ${tname} (${cols.map(safe).join(", ")}) VALUES\n${values.join(",\n")};`);
      }
      return { output: parts.join("\n\n") + "\n", note: { kind: "ok" as const, text: `${rows.length} rows · ${cols.length} columns` } };
    },
    [mode, dialect, table, create, batch, nested],
  );

  return (
    <Transform
      id={`sqld:${mode}`}
      sample={mode === "csv-sql" ? CSV : mode === "json-sql" ? JSON_S : SQL}
      run={run}
      inputLang={mode === "csv-sql" ? "text" : mode === "json-sql" ? "json" : "sql"}
      outputLang={mode === "sql-json" ? "json" : "sql"}
      inputTitle={mode === "csv-sql" ? "CSV" : mode === "json-sql" ? "JSON" : "INSERT statements"}
      outputTitle={mode === "sql-json" ? "JSON" : "SQL"}
      downloadName={mode === "sql-json" ? "rows.json" : `${table || "data"}.sql`}
      options={
        mode !== "sql-json" && (
          <>
            <Select value={dialect} onChange={setDialect} options={[["postgres", "PostgreSQL"], ["mysql", "MySQL"], ["sqlite", "SQLite"], ["sqlserver", "SQL Server"], ["oracle", "Oracle"]]} />
            <label className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-muted">Table</span>
              <TextInput value={table} onChange={(e) => setTable(e.target.value)} className="w-32 font-mono" />
            </label>
            <Toggle checked={create} onChange={setCreate} label="CREATE TABLE" />
            <NumberInput label="Rows per INSERT" value={batch} onChange={setBatch} min={1} max={10000} />
            {mode === "json-sql" && <Select label="Nested" value={nested} onChange={setNested} options={[["flatten", "Flatten to columns"], ["json", "Store as JSON"]]} />}
          </>
        )
      }
    />
  );
}
