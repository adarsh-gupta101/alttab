"use client";

import { useState } from "react";
import { Download, FolderOpen, Trash2 } from "lucide-react";
import { Button, downloadBlob, FileDrop, formatBytes, Pane, Select, Status, TextInput } from "@/components/ui/kit";

interface F { path: string; file: File }

async function walk(entry: FileSystemEntry, prefix = ""): Promise<F[]> {
  if (entry.isFile) return [{ path: prefix + entry.name, file: await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej)) }];
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) break;
    all.push(...batch);
  }
  return (await Promise.all(all.map((e) => walk(e, `${prefix}${entry.name}/`)))).flat();
}

export default function ZipCreate() {
  const [files, setFiles] = useState<F[]>([]);
  const [name, setName] = useState("archive");
  const [level, setLevel] = useState(6);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ size: number } | null>(null);

  const add = (list: F[]) => setFiles((cur) => [...cur.filter((c) => !list.some((l) => l.path === c.path)), ...list]);

  async function onDrop(e: React.DragEvent) {
    e.preventDefault();
    const items = Array.from(e.dataTransfer.items).map((i) => i.webkitGetAsEntry()).filter(Boolean) as FileSystemEntry[];
    add((await Promise.all(items.map((it) => walk(it)))).flat());
  }

  async function pickFolder() {
    const input = document.createElement("input");
    input.type = "file";
    input.webkitdirectory = true;
    input.onchange = () => add(Array.from(input.files ?? []).map((f) => ({ path: f.webkitRelativePath || f.name, file: f })));
    input.click();
  }

  async function build() {
    setBusy(true);
    const { zip } = await import("fflate");
    const tree: Record<string, [Uint8Array, { level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9; mtime: Date }]> = {};
    for (const f of files) tree[f.path] = [new Uint8Array(await f.file.arrayBuffer()), { level: (/\.(jpe?g|png|gif|webp|avif|mp4|mp3|zip|gz|7z|rar|woff2?)$/i.test(f.path) ? 0 : level) as 0, mtime: new Date(f.file.lastModified) }];
    zip(tree, (err, data) => {
      setBusy(false);
      if (err) return;
      setResult({ size: data.length });
      downloadBlob(new Blob([data as BlobPart], { type: "application/zip" }), `${name || "archive"}.zip`);
    });
  }

  const total = files.reduce((n, f) => n + f.file.size, 0);
  return (
    <div className="space-y-4">
      <div onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        <FileDrop onFiles={(f) => add(f.map((file) => ({ path: file.name, file })))} multiple><p className="text-sm font-medium">Drop files or whole folders here</p><p className="text-xs text-muted">Compressed on your device. Folder structure is kept.</p></FileDrop>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={pickFolder}><FolderOpen className="h-4 w-4" /> Add a folder</Button>
        <label className="flex items-center gap-2 text-[12px] text-muted">Name <TextInput value={name} onChange={(e) => setName(e.target.value)} className="w-40" />.zip</label>
        <Select label="Compression" value={level} onChange={setLevel} options={[[0, "Store (fastest)"], [1, "Fast"], [6, "Normal"], [9, "Maximum"]]} />
        <Button variant="primary" onClick={build} disabled={!files.length || busy} className="ml-auto"><Download className="h-4 w-4" /> {busy ? "Compressing…" : "Create ZIP"}</Button>
        {files.length > 0 && <Button variant="ghost" onClick={() => { setFiles([]); setResult(null); }}><Trash2 className="h-4 w-4" /></Button>}
      </div>
      {result && <Status kind="ok">Created {formatBytes(result.size)} from {formatBytes(total)} ({Math.round((1 - result.size / Math.max(1, total)) * 100)}% smaller). Already-compressed files (images, videos, archives) are stored as-is.</Status>}
      {files.length > 0 && (
        <Pane title={`${files.length} files · ${formatBytes(total)}`}>
          <ul className="max-h-96 overflow-auto text-[12.5px]">{files.map((f) => <li key={f.path} className="flex justify-between border-b border-border px-3.5 py-1.5"><span className="truncate font-mono">{f.path}</span><span className="flex shrink-0 items-center gap-2 text-faint">{formatBytes(f.file.size)}<button onClick={() => setFiles(files.filter((x) => x !== f))}><Trash2 className="h-3 w-3" /></button></span></li>)}</ul>
        </Pane>
      )}
    </div>
  );
}
