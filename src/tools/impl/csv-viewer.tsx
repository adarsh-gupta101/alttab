"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { DataTable } from "@/components/ui/DataTable";
import { CopyButton, FileDrop, formatBytes, Pane, Select, Status, Toggle } from "@/components/ui/kit";

export default function CsvViewer() {
  const [name, setName] = useState("");
  const [cols, setCols] = useState<string[]>([]);
  const [rows, setRows] = useState<unknown[][]>([]);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [col, setCol] = useState(-1);
  const [header, setHeader] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [stats, setStats] = useState<number | null>(null);

  async function load(f: File, hasHeader = header) {
    setErr("");
    setFile(f);
    setName(`${f.name} · ${formatBytes(f.size)}`);
    const Papa = (await import("papaparse")).default;
    const out: unknown[][] = [];
    let first: string[] | null = null;
    Papa.parse<string[]>(f, {
      worker: false,
      skipEmptyLines: true,
      dynamicTyping: true,
      chunk: (res) => {
        for (const r of res.data) {
          if (hasHeader && !first) first = r.map(String);
          else out.push(r);
        }
      },
      complete: () => {
        const width = Math.max(first?.length ?? 0, ...out.slice(0, 100).map((r) => r.length));
        setCols(first ?? Array.from({ length: width }, (_, i) => `col${i + 1}`));
        setRows(out);
      },
      error: (e) => setErr(e.message),
    });
  }

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) => (col < 0 ? r : [r[col]]).some((v) => String(v ?? "").toLowerCase().includes(s)));
  }, [rows, q, col]);

  const colStats = useMemo(() => {
    if (stats === null || !rows.length) return null;
    const vals = rows.map((r) => r[stats]);
    const nums = vals.filter((v): v is number => typeof v === "number");
    const distinct = new Set(vals.map(String));
    const counts = new Map<string, number>();
    vals.forEach((v) => counts.set(String(v), (counts.get(String(v)) ?? 0) + 1));
    return {
      filled: vals.filter((v) => v !== null && v !== "" && v !== undefined).length,
      distinct: distinct.size,
      min: nums.length ? Math.min(...nums) : null,
      max: nums.length ? Math.max(...nums) : null,
      mean: nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null,
      top: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
    };
  }, [rows, stats]);

  return (
    <div className="space-y-3">
      <FileDrop onFiles={(f) => load(f[0])} accept=".csv,.tsv,.txt"><p className="text-sm font-medium">{name || "Drop a CSV or TSV file (100 MB+ is fine)"}</p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative"><Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-faint" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter rows" className="h-8.5 w-64 rounded-lg border border-border bg-surface pl-8 text-[13px] outline-none focus:border-accent" /></div>
            <Select value={col} onChange={setCol} options={[[-1, "All columns"], ...cols.map((c, i) => [i, c] as [number, string])]} />
            <Toggle checked={header} onChange={(v) => { setHeader(v); if (file) load(file, v); }} label="First row is header" />
            <Select label="Column stats" value={stats ?? -1} onChange={(v) => setStats(v < 0 ? null : v)} options={[[-1, "None"], ...cols.map((c, i) => [i, c] as [number, string])]} />
            <span className="ml-auto text-sm text-muted">{filtered.length.toLocaleString()} of {rows.length.toLocaleString()} rows · {cols.length} columns</span>
          </div>
          {colStats && (
            <Pane title={`Column “${cols[stats!]}”`}>
              <div className="flex flex-wrap gap-6 p-3 text-[13px]">
                <span>Filled <b>{colStats.filled.toLocaleString()}</b></span><span>Distinct <b>{colStats.distinct.toLocaleString()}</b></span>
                {colStats.min !== null && <><span>Min <b>{colStats.min}</b></span><span>Max <b>{colStats.max}</b></span><span>Mean <b>{colStats.mean!.toFixed(3)}</b></span></>}
                <span className="text-muted">Top: {colStats.top.map(([v, n]) => `${v} (${n})`).join(", ")}</span>
              </div>
            </Pane>
          )}
          <DataTable columns={cols} rows={filtered} height={560} />
          <div className="flex justify-end"><CopyButton text={[cols.join("\t"), ...filtered.slice(0, 5000).map((r) => r.join("\t"))].join("\n")} label="Copy visible rows (TSV, max 5,000)" /></div>
        </>
      )}
    </div>
  );
}
