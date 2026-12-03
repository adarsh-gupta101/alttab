"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Download, FileText, Folder, Search } from "lucide-react";
import type { ToolProps } from "..";
import { readArchive, type Entry } from "@/lib/archives";
import { makeZip } from "@/lib/zip";
import { Button, CodeEditor, downloadBlob, FileDrop, formatBytes, Pane, Status } from "@/components/ui/kit";

const ACCEPT: Record<string, string> = { zip: ".zip,.jar,.war,.apk,.docx,.xlsx,.epub", tar: ".tar,.tgz,.tar.gz,.gz", gz: ".gz,.tgz,.gzip", "7z": ".7z", rar: ".rar" };
const TEXT = /\.(txt|md|json|ya?ml|xml|html?|css|js|ts|tsx|jsx|csv|log|ini|conf|cfg|toml|properties|sh|py|java|go|rs|rb|php|sql|env|gitignore|svg|mf)$/i;

export default function ArchiveTool({ preset }: ToolProps) {
  const kind = (preset?.kind as string) ?? "zip";
  const [name, setName] = useState("");
  const [format, setFormat] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<{ path: string; text?: string; url?: string } | null>(null);

  async function open(files: File[]) {
    setErr("");
    setBusy(true);
    setSel(null);
    try {
      const r = await readArchive(files[0], kind);
      setEntries(r.entries.sort((a, b) => a.path.localeCompare(b.path)));
      setFormat(r.format);
      setName(files[0].name);
    } catch (e) {
      setErr(`Couldn't open ${files[0].name}: ${(e as Error).message}`);
      setEntries([]);
    } finally {
      setBusy(false);
    }
  }

  const data = async (e: Entry) => e.data ?? (await e.getData!());
  async function preview(e: Entry) {
    const d = await data(e);
    if (TEXT.test(e.path) || (d.length < 200000 && !d.subarray(0, 2000).includes(0))) setSel({ path: e.path, text: new TextDecoder().decode(d.subarray(0, 500000)) });
    else if (/\.(png|jpe?g|gif|webp|avif|bmp|ico)$/i.test(e.path)) setSel({ path: e.path, url: URL.createObjectURL(new Blob([d as BlobPart])) });
    else setSel({ path: e.path });
  }
  async function downloadAll() {
    setBusy(true);
    const files = await Promise.all(entries.filter((e) => !e.dir).map(async (e) => ({ name: e.path, data: await data(e) })));
    downloadBlob(await makeZip(files), name.replace(/\.[^.]+(\.gz)?$/, "") + "-extracted.zip");
    setBusy(false);
  }

  const files = entries.filter((e) => !e.dir);
  const shown = useMemo(() => files.filter((e) => !q || e.path.toLowerCase().includes(q.toLowerCase())), [files, q]);
  const total = files.reduce((n, e) => n + e.size, 0);

  return (
    <div className="space-y-4">
      <FileDrop onFiles={open} accept={ACCEPT[kind]}>
        <p className="text-sm font-medium">{name ? `${name} · ${format}` : `Drop a ${kind === "tar" ? ".tar / .tar.gz / .tgz" : kind === "gz" ? ".gz" : `.${kind}`} archive`}</p>
        <p className="text-xs text-muted">{kind === "7z" || kind === "rar" ? "Extracted with libarchive compiled to WebAssembly." : "Extracted in your browser."} Nothing is uploaded.</p>
      </FileDrop>
      {busy && <Status kind="info">Working…</Status>}
      {err && <Status kind="error">{err}</Status>}
      {files.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <Pane title={`${files.length} files · ${formatBytes(total)}`} actions={<Button size="sm" variant="primary" onClick={downloadAll} disabled={busy}><Download className="h-3.5 w-3.5" /> All as .zip</Button>}>
            <div className="relative border-b border-border p-2"><Search className="absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 text-faint" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter files" className="h-8 w-full rounded-md bg-surface-2 pl-7 text-[13px] outline-none" /></div>
            <ul className="max-h-[520px] overflow-auto text-[12.5px]">
              {shown.map((e) => {
                const depth = e.path.split("/").length - 1;
                return (
                  <li key={e.path} className={clsx("group flex items-center gap-2 border-b border-border px-3 py-1.5 hover:bg-surface-2", sel?.path === e.path && "bg-accent-soft")}>
                    <button onClick={() => preview(e)} className="flex min-w-0 flex-1 items-center gap-2 text-left" style={{ paddingLeft: Math.min(depth, 6) * 10 }}>
                      {depth > 0 && <Folder className="h-3 w-3 shrink-0 text-faint" />}
                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate font-mono">{e.path}</span>
                    </button>
                    <span className="shrink-0 text-faint tabular-nums">{formatBytes(e.size)}</span>
                    <button onClick={async () => downloadBlob(new Blob([(await data(e)) as BlobPart]), e.path.split("/").pop()!)} className="opacity-0 group-hover:opacity-100" title="Download"><Download className="h-3.5 w-3.5 text-accent" /></button>
                  </li>
                );
              })}
            </ul>
          </Pane>
          <Pane title={sel?.path ?? "Preview"} bodyClassName="max-h-[580px] overflow-auto">
            {!sel ? <p className="p-8 text-center text-sm text-muted">Click a file to preview it.</p> : sel.text !== undefined ? <CodeEditor value={sel.text} readOnly minHeight="0" wrap /> : sel.url ? <div className="grid place-items-center p-4">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={sel.url} alt="" className="max-w-full" /></div> : <p className="p-8 text-center text-sm text-muted">Binary file. Use the download button.</p>}
          </Pane>
        </div>
      )}
    </div>
  );
}
