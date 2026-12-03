"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Table2 } from "lucide-react";
import { DataTable } from "@/components/ui/DataTable";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, FileDrop, Pane, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
const DEMO = `-- Query files you drop in as tables: SELECT * FROM 'sales.csv'
CREATE OR REPLACE TABLE events AS
  SELECT range AS id,
         ['signup','login','purchase','logout'][1 + (range % 4)] AS kind,
         DATE '2026-11-01' + INTERVAL (range % 30) DAY AS day,
         round(random() * 100, 2) AS amount
  FROM range(100000);

SELECT kind, count(*) AS events, round(sum(amount), 2) AS total, round(avg(amount), 2) AS avg
FROM events
GROUP BY kind
ORDER BY total DESC;`;

export default function Duckdb() {
  const db = useRef<any>(null);
  const conn = useRef<any>(null);
  const [status, setStatus] = useState("Loading DuckDB-WASM (~10 MB, cached after the first visit)…");
  const [query, setQuery] = usePref("duckdb:q", DEMO);
  const [res, setRes] = useState<{ cols: string[]; rows: unknown[][]; ms: number } | null>(null);
  const [err, setErr] = useState("");
  const [files, setFiles] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const duckdb: any = await import("@duckdb/duckdb-wasm");
        const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
        const workerUrl = URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`], { type: "text/javascript" }));
        const worker = new Worker(workerUrl);
        const d = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING), worker);
        await d.instantiate(bundle.mainModule, bundle.pthreadWorker);
        URL.revokeObjectURL(workerUrl);
        db.current = d;
        conn.current = await d.connect();
        setStatus("");
      } catch (e) {
        setStatus("");
        setErr(`DuckDB couldn't start: ${(e as Error).message}. It's downloaded from the jsDelivr CDN the first time; check your connection or try Chrome/Firefox.`);
      }
    })();
    return () => { conn.current?.close(); db.current?.terminate(); };
  }, []);

  async function addFiles(list: File[]) {
    for (const f of list) {
      await db.current.registerFileHandle(f.name, f, 2, true);
      setFiles((c) => Array.from(new Set([...c, f.name])));
    }
    const f = list[0].name;
    setQuery(f.endsWith(".parquet") ? `SELECT * FROM '${f}' LIMIT 100;\n\n-- DESCRIBE SELECT * FROM '${f}';` : f.endsWith(".json") || f.endsWith(".ndjson") ? `SELECT * FROM read_json_auto('${f}') LIMIT 100;` : `SELECT * FROM '${f}' LIMIT 100;\n\n-- SUMMARIZE SELECT * FROM '${f}';`);
  }

  async function run() {
    if (!conn.current) return;
    setErr("");
    const t0 = performance.now();
    try {
      const statements = query.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter((s) => s && !/^--[^\n]*$/.test(s));
      let table: any = null;
      for (const s of statements) table = await conn.current.query(s);
      if (!table) return setRes(null);
      const cols: string[] = table.schema.fields.map((f: any) => f.name);
      const rows = table.toArray().slice(0, 100000).map((r: any) => cols.map((c) => { const v = r[c]; return v?.toJSON ? v.toJSON() : v; }));
      setRes({ cols, rows, ms: performance.now() - t0 });
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      {status && <Status kind="info">{status}</Status>}
      {err && <Status kind="error">{err}</Status>}
      <FileDrop onFiles={addFiles} accept=".csv,.tsv,.parquet,.json,.ndjson,.jsonl" multiple className="!p-4"><p className="text-sm font-medium">Drop CSV, Parquet or JSON files to query them with SQL</p><p className="text-xs text-muted">Files stay on your machine; DuckDB reads them directly.</p></FileDrop>
      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
        <Pane title="Files">{files.length ? <ul className="text-[12.5px]">{files.map((f) => <li key={f}><button onClick={() => setQuery(`SELECT * FROM '${f}' LIMIT 100;`)} className="flex w-full items-center gap-2 border-b border-border px-3 py-1.5 text-left font-mono hover:bg-surface-2"><Table2 className="h-3.5 w-3.5 text-accent" />{f}</button></li>)}</ul> : <p className="p-3 text-[12px] text-faint">No files yet</p>}</Pane>
        <div className="space-y-3">
          <Pane title="SQL (Ctrl+Enter)" actions={<Button size="sm" variant="primary" onClick={run} disabled={!!status}><Play className="h-3.5 w-3.5" /> Run</Button>} bodyClassName="h-[240px] overflow-auto">
            <div onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); } }}><CodeEditor value={query} onChange={setQuery} lang="sql" minHeight="240px" /></div>
          </Pane>
          {res && (
            <>
              <p className="text-[12px] text-muted">{res.rows.length.toLocaleString()} rows · {res.ms.toFixed(0)} ms</p>
              <DataTable columns={res.cols} rows={res.rows} height={Math.min(480, 40 + res.rows.length * 30)} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
