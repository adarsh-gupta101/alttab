"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Download, Play, Table2 } from "lucide-react";
import type { Database, SqlJsStatic } from "sql.js";
import type { ToolProps } from "..";
import { DataTable } from "@/components/ui/DataTable";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, downloadBlob, FileDrop, Pane, Status } from "@/components/ui/kit";

let SQL: Promise<SqlJsStatic> | null = null;
const getSql = () => (SQL ??= import("sql.js").then((m) => m.default({ locateFile: () => "/vendor/sql-wasm.wasm" })));

const SEED = `CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, country TEXT, joined DATE);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers(id), total REAL, status TEXT, placed_at DATE);
INSERT INTO customers VALUES (1,'Ada','UK','2026-01-04'),(2,'Alan','UK','2026-02-11'),(3,'Grace','US','2026-02-20'),(4,'Linus','FI','2026-03-01'),(5,'Margaret','US','2026-04-15');
INSERT INTO orders VALUES (1,1,120.5,'paid','2026-05-01'),(2,1,42.0,'paid','2026-05-03'),(3,2,15.25,'refunded','2026-05-04'),(4,3,310.0,'paid','2026-05-10'),(5,3,89.9,'pending','2026-05-12'),(6,5,64.0,'paid','2026-05-13');`;
const QUERY = `SELECT c.name, c.country, COUNT(o.id) AS orders, ROUND(SUM(o.total), 2) AS revenue
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'
GROUP BY c.id
ORDER BY revenue DESC;`;

interface Result { columns: string[]; values: unknown[][] }

export default function Sqlite({ preset }: ToolProps) {
  const mode = (preset?.mode as string) ?? "playground";
  const db = useRef<Database | null>(null);
  const [ready, setReady] = useState(false);
  const [tables, setTables] = useState<{ name: string; rows: number; sql: string }[]>([]);
  const [query, setQuery] = usePref(`sqlite:${mode}:q`, mode === "playground" ? QUERY : "");
  const [results, setResults] = useState<Result[]>([]);
  const [err, setErr] = useState("");
  const [ms, setMs] = useState(0);
  const [name, setName] = useState("");

  function refresh() {
    const d = db.current!;
    const t = d.exec("SELECT name, sql FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name")[0];
    setTables((t?.values ?? []).map(([n, sql]) => ({ name: String(n), sql: String(sql ?? ""), rows: Number(d.exec(`SELECT COUNT(*) FROM "${String(n).replace(/"/g, '""')}"`)[0]?.values[0][0] ?? 0) })));
  }

  useEffect(() => {
    (async () => {
      const S = await getSql();
      if (mode === "playground") {
        db.current = new S.Database();
        db.current.exec(SEED);
        refresh();
        setReady(true);
      }
    })().catch((e) => setErr(String(e.message ?? e)));
    return () => db.current?.close();
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openFile(f: File[]) {
    setErr("");
    const S = await getSql();
    try {
      if (mode === "csv") {
        const Papa = (await import("papaparse")).default;
        db.current ??= new S.Database();
        for (const file of f) {
          const res = Papa.parse<Record<string, unknown>>(await file.text(), { header: true, dynamicTyping: true, skipEmptyLines: true });
          const t = file.name.replace(/\.\w+$/, "").replace(/\W+/g, "_").toLowerCase() || "data";
          const cols = res.meta.fields ?? [];
          db.current.exec(`DROP TABLE IF EXISTS "${t}"; CREATE TABLE "${t}" (${cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(", ")});`);
          const stmt = db.current.prepare(`INSERT INTO "${t}" VALUES (${cols.map(() => "?").join(",")})`);
          db.current.exec("BEGIN");
          for (const r of res.data) stmt.run(cols.map((c) => (r[c] === undefined ? null : (r[c] as never))));
          db.current.exec("COMMIT");
          stmt.free();
          if (!query) setQuery(`SELECT * FROM "${t}" LIMIT 100;`);
        }
      } else {
        db.current?.close();
        db.current = new S.Database(new Uint8Array(await f[0].arrayBuffer()));
      }
      setName(f.map((x) => x.name).join(", "));
      refresh();
      setReady(true);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  function run(sql = query) {
    if (!db.current) return;
    setErr("");
    const t0 = performance.now();
    try {
      const r = db.current.exec(sql);
      setResults(r);
      setMs(performance.now() - t0);
      if (/\b(create|drop|alter|insert|update|delete)\b/i.test(sql)) refresh();
    } catch (e) {
      setErr((e as Error).message);
      setResults([]);
    }
  }

  return (
    <div className="space-y-4">
      {mode !== "playground" && (
        <FileDrop onFiles={openFile} accept={mode === "csv" ? ".csv,.tsv" : ".db,.sqlite,.sqlite3,.db3"} multiple={mode === "csv"}>
          <p className="text-sm font-medium">{name || (mode === "csv" ? "Drop one or more CSV files. Each becomes a table." : "Drop a SQLite database (.db, .sqlite)")}</p>
          <p className="text-xs text-muted">Runs SQLite compiled to WebAssembly. Your data stays in this tab.</p>
        </FileDrop>
      )}
      {ready && (
        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
          <Pane title="Tables" actions={<Button size="sm" variant="ghost" title="Download database" onClick={() => downloadBlob(new Blob([db.current!.export() as BlobPart]), "database.sqlite")}><Download className="h-3.5 w-3.5" /></Button>}>
            <ul className="text-[13px]">
              {tables.map((t) => (
                <li key={t.name}><button onClick={() => { const q = `SELECT * FROM "${t.name}" LIMIT 200;`; setQuery(q); run(q); }} title={t.sql} className="flex w-full items-center gap-2 border-b border-border px-3 py-1.5 text-left hover:bg-surface-2"><Table2 className="h-3.5 w-3.5 text-accent" /><span className="flex-1 truncate font-mono">{t.name}</span><span className="text-[11px] text-faint">{t.rows.toLocaleString()}</span></button></li>
              ))}
            </ul>
          </Pane>
          <div className="space-y-3">
            <Pane title="SQL (Ctrl+Enter to run)" actions={<Button size="sm" variant="primary" onClick={() => run()}><Play className="h-3.5 w-3.5" /> Run</Button>} bodyClassName="h-[200px] overflow-auto">
              <div onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); } }}><CodeEditor value={query} onChange={setQuery} lang="sql" minHeight="200px" /></div>
            </Pane>
            {err && <Status kind="error">{err}</Status>}
            {results.map((r, i) => (
              <div key={i} className={clsx(i > 0 && "pt-2")}>
                <p className="mb-1.5 text-[12px] text-muted">{r.values.length.toLocaleString()} rows · {ms.toFixed(1)} ms</p>
                <DataTable columns={r.columns} rows={r.values} height={Math.min(480, 40 + r.values.length * 30)} />
              </div>
            ))}
            {!err && results.length === 0 && <p className="text-sm text-muted">Run a query to see results. Statements that change data show no rows.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
