"use client";

import { useState } from "react";
import { DataTable } from "@/components/ui/DataTable";
import { CopyButton, FileDrop, formatBytes, NumberInput, Pane, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */

export default function Parquet() {
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<{ rows: number; groups: number; created?: string; schema: { name: string; type: string }[] } | null>(null);
  const [data, setData] = useState<{ cols: string[]; rows: unknown[][] } | null>(null);
  const [limit, setLimit] = useState(1000);
  const [err, setErr] = useState("");

  async function load(f: File, max = limit) {
    setErr("");
    setFile(f);
    try {
      const hp: any = await import("hyparquet");
      const buf = await f.arrayBuffer();
      const md = hp.parquetMetadata(buf);
      const schema = hp.parquetSchema ? hp.parquetSchema(md) : null;
      const fields = (schema?.children ?? []).map((c: any) => ({ name: c.element.name, type: c.element.logical_type?.type ?? c.element.converted_type ?? c.element.type ?? (c.children ? "STRUCT/LIST" : "?") }));
      setMeta({ rows: Number(md.num_rows), groups: md.row_groups.length, created: md.created_by, schema: fields });
      const rows: unknown[][] = [];
      await hp.parquetRead({ file: buf, rowEnd: Math.min(max, Number(md.num_rows)), onComplete: (r: unknown[][]) => rows.push(...r) });
      setData({ cols: fields.map((x: { name: string }) => x.name), rows });
    } catch (e) {
      setErr("Couldn't read the Parquet file: " + (e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <FileDrop onFiles={(f) => load(f[0])} accept=".parquet,.pq"><p className="text-sm font-medium">{file ? `${file.name} · ${formatBytes(file.size)}` : "Drop a .parquet file"}</p><p className="text-xs text-muted">Read with hyparquet (pure JavaScript). For SQL on Parquet, use the DuckDB Playground.</p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {meta && (
        <>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span><b>{meta.rows.toLocaleString()}</b> rows</span><span><b>{meta.schema.length}</b> columns</span><span><b>{meta.groups}</b> row groups</span>
            {meta.created && <span className="text-muted">written by {meta.created}</span>}
            <span className="ml-auto"><NumberInput label="Rows to load" value={limit} onChange={(v) => { setLimit(v); if (file) load(file, v); }} min={10} max={200000} /></span>
          </div>
          <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
            <Pane title="Schema"><table className="w-full text-[12.5px]"><tbody>{meta.schema.map((s) => <tr key={s.name} className="border-b border-border last:border-0"><td className="px-3 py-1 font-mono">{s.name}</td><td className="px-3 py-1 text-right font-mono text-[11px] text-accent">{String(s.type)}</td></tr>)}</tbody></table></Pane>
            <div className="space-y-2">
              {data && <DataTable columns={data.cols} rows={data.rows} height={520} />}
              {data && <div className="flex justify-end"><CopyButton text={JSON.stringify(data.rows.slice(0, 1000).map((r) => Object.fromEntries(data.cols.map((c, i) => [c, r[i]]))), (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2)} label="Copy first 1,000 as JSON" /></div>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
