"use client";

import { useEffect, useState } from "react";
import { usePref } from "@/lib/storage";
import { FileDrop, formatBytes, Pane, Segmented, Status, TextArea } from "@/components/ui/kit";

interface Row { name: string; size: number; ms: number }

async function measure(data: Uint8Array) {
  const f = await import("fflate");
  const rows: Row[] = [];
  const t = (name: string, fn: () => number) => {
    const s = performance.now();
    const size = fn();
    rows.push({ name, size, ms: performance.now() - s });
  };
  t("gzip -1 (fast)", () => f.gzipSync(data, { level: 1 }).length);
  t("gzip -6 (default)", () => f.gzipSync(data, { level: 6 }).length);
  t("gzip -9 (max)", () => f.gzipSync(data, { level: 9 }).length);
  try {
    const brotli = await (await import("brotli-wasm")).default;
    t("Brotli q4 (dynamic)", () => brotli.compress(data, { quality: 4 }).length);
    t("Brotli q11 (static max)", () => brotli.compress(data, { quality: 11 }).length);
  } catch {}
  return rows;
}

export default function CompressSize() {
  const [mode, setMode] = useState<"text" | "file">("text");
  const [text, setText] = usePref("csize:text", "<!doctype html><html><head><title>Example</title></head><body>" + "<div class=\"card\"><h2>Hello</h2><p>Lorem ipsum dolor sit amet.</p></div>".repeat(40) + "</body></html>");
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [orig, setOrig] = useState(0);

  useEffect(() => {
    let c = false;
    (async () => {
      const data = mode === "file" ? (file ? new Uint8Array(await file.arrayBuffer()) : null) : new TextEncoder().encode(text);
      if (!data) return setRows(null);
      setOrig(data.length);
      const r = await measure(data);
      if (!c) setRows(r);
    })();
    return () => {
      c = true;
    };
  }, [mode, text, file]);

  const best = rows ? Math.min(...rows.map((r) => r.size)) : 0;
  return (
    <div className="space-y-4">
      <Segmented value={mode} onChange={setMode} options={[["text", "Paste text"], ["file", "Choose a file"]]} />
      {mode === "text" ? <Pane title="Content"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="break-all" /></Pane> : <FileDrop onFiles={(f) => setFile(f[0])}><p className="text-sm font-medium">{file ? `${file.name} · ${formatBytes(file.size)}` : "Drop a JS, CSS, HTML, JSON or any file"}</p></FileDrop>}
      {rows && (
        <Pane title={`Original: ${formatBytes(orig)}`}>
          <table className="w-full text-[13px]">
            <tbody>
              {rows.map((r) => (
                <tr key={r.name} className="border-b border-border last:border-0">
                  <td className="w-52 px-3.5 py-2 font-medium">{r.name}</td>
                  <td className="px-3.5 py-2"><div className="h-3 rounded bg-surface-3"><div className={`h-3 rounded ${r.size === best ? "bg-ok" : "bg-accent"}`} style={{ width: `${Math.max(1, (r.size / orig) * 100)}%` }} /></div></td>
                  <td className="w-24 px-3.5 py-2 text-right font-mono tabular-nums">{formatBytes(r.size)}</td>
                  <td className="w-20 px-3.5 py-2 text-right text-ok tabular-nums">−{orig ? Math.round((1 - r.size / orig) * 100) : 0}%</td>
                  <td className="w-20 px-3.5 py-2 text-right text-[12px] text-faint tabular-nums">{r.ms.toFixed(1)} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
      )}
      <Status kind="info">CDNs usually serve Brotli to modern browsers and gzip as a fallback. Images, video and fonts (WOFF2) are already compressed, so they barely shrink.</Status>
    </div>
  );
}
