"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { diffLines } from "diff";
import { bytesToHex } from "@/lib/bytes";
import { FileDrop, formatBytes, Pane, Status, Toggle } from "@/components/ui/kit";

interface Entry {
  size: number;
  hash: string;
  data: Uint8Array;
}

async function readArchive(file: File): Promise<Map<string, Entry>> {
  const { unzipSync } = await import("fflate");
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const out = new Map<string, Entry>();
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith("/")) continue;
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data as BufferSource));
    out.set(name, { size: data.length, hash: bytesToHex(digest).slice(0, 16), data });
  }
  return out;
}

const isText = (d: Uint8Array) => {
  const sample = d.subarray(0, 4096);
  return !sample.includes(0);
};

export default function ZipDiff() {
  const [a, setA] = useState<{ name: string; files: Map<string, Entry> } | null>(null);
  const [b, setB] = useState<{ name: string; files: Map<string, Entry> } | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [hideSame, setHideSame] = useState(true);

  const load = (set: typeof setA) => async (f: File[]) => {
    setErr("");
    try {
      set({ name: f[0].name, files: await readArchive(f[0]) });
    } catch (e) {
      setErr(`${f[0].name}: ${(e as Error).message}. Only ZIP-based archives (.zip, .jar, .war, .apk, .docx, .xlsx) are supported.`);
    }
  };

  const rows = useMemo(() => {
    if (!a || !b) return [];
    const names = Array.from(new Set([...a.files.keys(), ...b.files.keys()])).sort();
    return names.map((n) => {
      const x = a.files.get(n);
      const y = b.files.get(n);
      const status = !x ? "added" : !y ? "removed" : x.hash === y.hash ? "same" : "changed";
      return { n, x, y, status };
    });
  }, [a, b]);

  const selRow = rows.find((r) => r.n === sel);
  const textDiff = useMemo(() => {
    if (!selRow?.x || !selRow.y || selRow.status !== "changed" || !isText(selRow.x.data) || !isText(selRow.y.data)) return null;
    const dec = new TextDecoder();
    return diffLines(dec.decode(selRow.x.data), dec.decode(selRow.y.data));
  }, [selRow]);

  const count = (s: string) => rows.filter((r) => r.status === s).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FileDrop onFiles={load(setA)} accept=".zip,.jar,.war,.ear,.apk,.aar,.docx,.xlsx,.pptx,.epub,.whl"><p className="text-sm font-medium">{a ? `Old: ${a.name} (${a.files.size} files)` : "Drop the OLD archive"}</p></FileDrop>
        <FileDrop onFiles={load(setB)} accept=".zip,.jar,.war,.ear,.apk,.aar,.docx,.xlsx,.pptx,.epub,.whl"><p className="text-sm font-medium">{b ? `New: ${b.name} (${b.files.size} files)` : "Drop the NEW archive"}</p></FileDrop>
      </div>
      {err && <Status kind="error">{err}</Status>}
      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-ok">+{count("added")} added</span>
            <span className="text-bad">−{count("removed")} removed</span>
            <span className="text-warn">~{count("changed")} changed</span>
            <span className="text-muted">{count("same")} identical</span>
            <span className="ml-auto"><Toggle checked={hideSame} onChange={setHideSame} label="Hide identical files" /></span>
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <Pane title="Files" bodyClassName="max-h-[560px] overflow-auto">
              <ul className="text-[12.5px]">
                {rows.filter((r) => !hideSame || r.status !== "same").map((r) => (
                  <li key={r.n}>
                    <button onClick={() => setSel(r.n)} className={clsx("flex w-full items-center gap-2 border-b border-border px-3 py-1.5 text-left hover:bg-surface-2", sel === r.n && "bg-accent-soft")}>
                      <span className={clsx("w-4 font-mono font-bold", r.status === "added" ? "text-ok" : r.status === "removed" ? "text-bad" : r.status === "changed" ? "text-warn" : "text-faint")}>{{ added: "+", removed: "−", changed: "~", same: "=" }[r.status]}</span>
                      <span className="min-w-0 flex-1 truncate font-mono">{r.n}</span>
                      <span className="shrink-0 text-[11px] text-faint tabular-nums">
                        {r.x && formatBytes(r.x.size)}
                        {r.x && r.y && r.x.size !== r.y.size && " → "}
                        {r.y && (!r.x || r.x.size !== r.y.size) && formatBytes(r.y.size)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Pane>
            <Pane title={sel ?? "Select a changed file"} bodyClassName="max-h-[560px] overflow-auto">
              {!selRow ? (
                <p className="p-6 text-center text-sm text-muted">Click a file to compare its contents.</p>
              ) : textDiff ? (
                <div className="font-mono text-[12px] leading-6">
                  {textDiff.flatMap((c, i) => c.value.replace(/\n$/, "").split("\n").map((l, j) => <div key={`${i}-${j}`} className={clsx("px-3 whitespace-pre-wrap break-all", c.added && "bg-ok/10", c.removed && "bg-bad/10")}><span className="mr-2 text-faint">{c.added ? "+" : c.removed ? "−" : " "}</span>{l}</div>))}
                </div>
              ) : (
                <div className="space-y-1 p-4 text-[13px]">
                  <p>Status: <b>{selRow.status}</b></p>
                  {selRow.x && <p className="font-mono text-[12px] text-muted">old: {formatBytes(selRow.x.size)} · sha256 {selRow.x.hash}…</p>}
                  {selRow.y && <p className="font-mono text-[12px] text-muted">new: {formatBytes(selRow.y.size)} · sha256 {selRow.y.hash}…</p>}
                  {selRow.status === "changed" && <p className="text-muted">Binary file: contents differ.</p>}
                </div>
              )}
            </Pane>
          </div>
        </>
      )}
    </div>
  );
}
