"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import type { ToolProps } from "..";
import { Button, downloadBlob, FileDrop, formatBytes, NumberInput, Pane, Select, Status } from "@/components/ui/kit";

function Split() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"size" | "count" | "lines">("size");
  const [mb, setMb] = useState(25);
  const [count, setCount] = useState(4);
  const [linesPer, setLinesPer] = useState(100000);
  const [keepHeader, setKeepHeader] = useState(true);
  const [parts, setParts] = useState<{ name: string; blob: Blob }[]>([]);
  const [busy, setBusy] = useState(false);

  async function split() {
    if (!file) return;
    setBusy(true);
    const out: { name: string; blob: Blob }[] = [];
    const pad = (n: number, total: number) => String(n).padStart(String(total).length, "0");
    if (mode === "lines") {
      const text = await file.text();
      const all = text.split("\n");
      const header = keepHeader ? all[0] : null;
      const body = keepHeader ? all.slice(1) : all;
      const total = Math.ceil(body.length / linesPer);
      for (let i = 0; i < total; i++) {
        const chunk = body.slice(i * linesPer, (i + 1) * linesPer);
        out.push({ name: file.name.replace(/(\.\w+)?$/, `.part${pad(i + 1, total)}$1`), blob: new Blob([(header !== null ? header + "\n" : "") + chunk.join("\n")]) });
      }
    } else {
      const size = mode === "size" ? Math.max(1, mb) * 1024 * 1024 : Math.ceil(file.size / Math.max(1, count));
      const total = Math.ceil(file.size / size);
      for (let i = 0; i < total; i++) out.push({ name: `${file.name}.${pad(i + 1, Math.max(total, 100))}`, blob: file.slice(i * size, (i + 1) * size) });
    }
    setParts(out);
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <FileDrop onFiles={(f) => { setFile(f[0]); setParts([]); }}><p className="text-sm font-medium">{file ? `${file.name} · ${formatBytes(file.size)}` : "Drop a file to split"}</p></FileDrop>
      {file && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-3">
          <Select value={mode} onChange={setMode} options={[["size", "By size"], ["count", "Into N equal parts"], ["lines", "By lines (text/CSV)"]]} />
          {mode === "size" && <NumberInput label="MB per part" value={mb} onChange={setMb} min={1} />}
          {mode === "count" && <NumberInput label="Parts" value={count} onChange={setCount} min={2} max={1000} />}
          {mode === "lines" && <><NumberInput label="Lines per part" value={linesPer} onChange={setLinesPer} min={1} /><label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={keepHeader} onChange={(e) => setKeepHeader(e.target.checked)} /> Repeat header row</label></>}
          <Button variant="primary" onClick={split} disabled={busy}>{busy ? "Splitting…" : "Split"}</Button>
        </div>
      )}
      {parts.length > 0 && (
        <Pane title={`${parts.length} parts`}>
          <ul className="max-h-96 overflow-auto">{parts.map((p) => <li key={p.name} className="flex items-center justify-between border-b border-border px-3.5 py-1.5 text-[13px]"><span className="font-mono">{p.name}</span><span className="flex items-center gap-3 text-faint">{formatBytes(p.blob.size)}<Button size="sm" variant="ghost" onClick={() => downloadBlob(p.blob, p.name)}><Download className="h-3.5 w-3.5" /></Button></span></li>)}</ul>
          <div className="border-t border-border p-3 text-[12px] text-muted">Rejoin with the File Joiner, or on the command line: <code className="font-mono">cat {file?.name}.* &gt; {file?.name}</code> (Windows: <code className="font-mono">copy /b {file?.name}.001+{file?.name}.002 out</code>)</div>
        </Pane>
      )}
    </div>
  );
}

function Join() {
  const [files, setFiles] = useState<File[]>([]);
  const [name, setName] = useState("");
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return (
    <div className="space-y-4">
      <FileDrop onFiles={(f) => { setFiles((c) => [...c, ...f]); if (!name) setName(f[0].name.replace(/\.(part)?\d+(\.\w+)?$/, "$2")); }} multiple><p className="text-sm font-medium">Drop all the parts (.001, .002… or .part1, .part2…)</p></FileDrop>
      {sorted.length > 0 && (
        <>
          <Pane title={`${sorted.length} parts in this order (sorted by name)`}>
            <ol className="max-h-72 overflow-auto">{sorted.map((f, i) => <li key={f.name + i} className="flex justify-between border-b border-border px-3.5 py-1.5 font-mono text-[12.5px]"><span>{i + 1}. {f.name}</span><span className="text-faint">{formatBytes(f.size)}</span></li>)}</ol>
          </Pane>
          <div className="flex items-center gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} className="h-9 flex-1 rounded-lg border border-border bg-surface px-3 font-mono text-[13px]" />
            <Button variant="primary" onClick={() => downloadBlob(new Blob(sorted), name || "joined.bin")}><Download className="h-4 w-4" /> Join & download ({formatBytes(sorted.reduce((n, f) => n + f.size, 0))})</Button>
            <Button variant="ghost" onClick={() => setFiles([])}>Clear</Button>
          </div>
          <Status kind="info">Parts are joined in natural name order. Large joins are streamed by the browser, without loading everything into memory.</Status>
        </>
      )}
    </div>
  );
}

export default function FileSplit({ preset }: ToolProps) {
  return preset?.mode === "join" ? <Join /> : <Split />;
}
