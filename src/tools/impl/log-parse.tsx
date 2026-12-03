"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { usePref } from "@/lib/storage";
import { parseLine, sniff, SAMPLE_APP_LOG, type Format } from "@/lib/logs";
import { DataTable } from "@/components/ui/DataTable";
import { CopyButton, DownloadButton, FileDrop, Pane, Select, Status, TextArea, TextInput } from "@/components/ui/kit";

export default function LogParse() {
  const [text, setText] = usePref("logparse:text", SAMPLE_APP_LOG);
  const [fmt, setFmt] = useState<"auto" | Format | "regex">("auto");
  const [pattern, setPattern] = useState("^(?<time>\\S+ \\S+) (?<level>\\w+)\\s+\\[(?<thread>[^\\]]+)\\] (?<logger>\\S+) - (?<message>.*)$");
  const d = useDeferredValue(text);
  const { rows, cols, detected, err, skipped } = useMemo(() => {
    const lines = d.split(/\r?\n/).filter((l) => l.trim());
    const detected = sniff(lines);
    let custom: RegExp | undefined;
    if (fmt === "regex") { try { custom = new RegExp(pattern); } catch (e) { return { rows: [], cols: [], detected, err: (e as Error).message, skipped: 0 }; } }
    const use = fmt === "auto" || fmt === "regex" ? detected : fmt;
    const recs: Record<string, unknown>[] = [];
    let skipped = 0;
    for (const l of lines) {
      const r = parseLine(l, use, custom);
      if (r) recs.push(r);
      else skipped++;
    }
    if (use === "plain" && !custom) {
      // continuation lines (stack traces) attach to the previous record
      for (let i = recs.length - 1; i > 0; i--) if (!recs[i].time && !recs[i].level) { recs[i - 1].message = `${recs[i - 1].message}\n${recs[i].message}`; recs.splice(i, 1); }
    }
    const cols = [...new Set(recs.flatMap((r) => Object.keys(r)))];
    return { rows: recs.map((r) => cols.map((c) => r[c] ?? null)), cols, detected, err: "", skipped };
  }, [d, fmt, pattern]);
  const asJson = () => JSON.stringify(rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]]))), null, 2);
  const asCsv = () => [cols.join(","), ...rows.map((r) => r.map((v) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(","))].join("\n");
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
        <Pane title="Raw logs"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={9} /></Pane>
        <div className="space-y-2">
          <Select label="Format" value={fmt} onChange={setFmt} options={[["auto", `Auto (${detected})`], ["json", "JSON lines"], ["logfmt", "logfmt (key=value)"], ["clf", "Apache / Nginx"], ["syslog", "Syslog"], ["plain", "App log (level/thread/logger)"], ["regex", "Custom regex (named groups)"]]} />
          {fmt === "regex" && <TextInput value={pattern} onChange={(e) => setPattern(e.target.value)} className="w-full font-mono text-[12px]" />}
          <FileDrop onFiles={async (f) => setText(await f[0].text())} className="!p-3"><p className="text-[12.5px]">Drop a log file</p></FileDrop>
          <div className="flex flex-wrap gap-2"><CopyButton text={asJson} label="Copy JSON" /><DownloadButton data={asCsv} filename="logs.csv" type="text/csv" label="CSV" /><DownloadButton data={asJson} filename="logs.json" type="application/json" label="JSON" /></div>
        </div>
      </div>
      {err ? <Status kind="error">{err}</Status> : <Status kind="info">{rows.length.toLocaleString()} records · {cols.length} fields{skipped ? ` · ${skipped} lines didn't match` : ""}</Status>}
      <DataTable columns={cols} rows={rows} height={460} />
    </div>
  );
}
