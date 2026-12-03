"use client";

import { useEffect, useRef, useState } from "react";
import { Button, FileDrop, formatBytes, Pane, Select, TextInput } from "@/components/ui/kit";

const ROW_H = 22;

export default function HexView() {
  const [file, setFile] = useState<File | null>(null);
  const [width, setWidth] = useState(16);
  const [cache, setCache] = useState<{ start: number; bytes: Uint8Array }>({ start: 0, bytes: new Uint8Array() });
  const [scroll, setScroll] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const [goto, setGoto] = useState("");
  const [find, setFind] = useState("");
  const [found, setFound] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const rows = file ? Math.ceil(file.size / width) : 0;
  const first = Math.floor(scroll / ROW_H);
  const visible = 40;

  useEffect(() => {
    if (!file) return;
    const start = Math.max(0, (first - 20) * width);
    const end = Math.min(file.size, (first + visible + 40) * width);
    if (start >= cache.start && end <= cache.start + cache.bytes.length) return;
    file.slice(start, end).arrayBuffer().then((b) => setCache({ start, bytes: new Uint8Array(b) }));
  }, [file, first, width]); // eslint-disable-line react-hooks/exhaustive-deps

  const byte = (i: number) => (i >= cache.start && i < cache.start + cache.bytes.length ? cache.bytes[i - cache.start] : undefined);
  const jump = (off: number) => {
    box.current?.scrollTo({ top: Math.floor(off / width) * ROW_H - 100 });
    setSel(off);
  };

  async function search() {
    if (!file || !find) return;
    const pat = /^[0-9a-f\s]+$/i.test(find) && find.replace(/\s/g, "").length % 2 === 0 ? find.replace(/\s/g, "").match(/../g)!.map((h) => parseInt(h, 16)) : Array.from(new TextEncoder().encode(find));
    const startAt = (found ?? -1) + 1;
    const CH = 1 << 20;
    for (let off = startAt; off < file.size; off += CH - pat.length) {
      const buf = new Uint8Array(await file.slice(off, off + CH).arrayBuffer());
      for (let i = 0; i <= buf.length - pat.length; i++) {
        if (pat.every((p, k) => buf[i + k] === p)) {
          setFound(off + i);
          jump(off + i);
          return;
        }
      }
    }
    setFound(null);
  }

  const view = sel !== null && file ? (() => {
    const b = Array.from({ length: 8 }, (_, k) => byte(sel + k) ?? 0);
    const dv = new DataView(new Uint8Array(b).buffer);
    return [["Offset", `${sel} (0x${sel.toString(16)})`], ["Int8 / UInt8", `${dv.getInt8(0)} / ${dv.getUint8(0)}`], ["Int16 LE / BE", `${dv.getInt16(0, true)} / ${dv.getInt16(0)}`], ["UInt32 LE / BE", `${dv.getUint32(0, true)} / ${dv.getUint32(0)}`], ["Float32 LE", String(dv.getFloat32(0, true))], ["Float64 LE", String(dv.getFloat64(0, true))], ["Binary", b[0].toString(2).padStart(8, "0")]];
  })() : null;

  return (
    <div className="space-y-4">
      <FileDrop onFiles={(f) => { setFile(f[0]); setCache({ start: 0, bytes: new Uint8Array() }); setSel(null); setFound(null); box.current?.scrollTo({ top: 0 }); }}><p className="text-sm font-medium">{file ? `${file.name} · ${formatBytes(file.size)}` : "Drop any file (any size, read in chunks)"}</p></FileDrop>
      {file && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Select label="Bytes per row" value={width} onChange={setWidth} options={[[8, "8"], [16, "16"], [32, "32"]]} />
            <TextInput value={goto} onChange={(e) => setGoto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && jump(goto.startsWith("0x") ? parseInt(goto, 16) : +goto)} placeholder="Go to offset (123 or 0x7b)" className="w-48 font-mono" />
            <TextInput value={find} onChange={(e) => { setFind(e.target.value); setFound(null); }} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="Find text or hex (de ad be ef)" className="w-56 font-mono" />
            <Button size="sm" onClick={search}>Find next</Button>
            {found === null && find && <span className="text-[12px] text-faint">Press Enter to search</span>}
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div ref={box} onScroll={(e) => setScroll((e.target as HTMLDivElement).scrollTop)} className="h-[560px] overflow-auto rounded-xl border border-border bg-surface font-mono text-[12.5px]">
              <div style={{ height: rows * ROW_H, position: "relative" }}>
                {Array.from({ length: Math.min(visible, rows - first) }, (_, k) => {
                  const r = first + k;
                  const off = r * width;
                  return (
                    <div key={r} className="absolute flex gap-4 px-3 whitespace-pre" style={{ top: r * ROW_H, height: ROW_H, lineHeight: `${ROW_H}px` }}>
                      <span className="text-faint">{off.toString(16).padStart(8, "0")}</span>
                      <span>{Array.from({ length: width }, (_, i) => { const b = byte(off + i); const at = off + i; return <span key={i} onClick={() => b !== undefined && setSel(at)} className={`cursor-pointer ${sel === at ? "bg-accent text-accent-fg" : found !== null && at >= found && at < found + Math.max(1, find.replace(/\s/g, "").length / 2) ? "bg-warn/40" : b === 0 ? "text-faint" : ""}`}>{b === undefined ? "  " : b.toString(16).padStart(2, "0")}{i % 8 === 7 ? "  " : " "}</span>; })}</span>
                      <span className="text-muted">{Array.from({ length: width }, (_, i) => { const b = byte(off + i); return b === undefined ? " " : b >= 32 && b < 127 ? String.fromCharCode(b) : "·"; }).join("")}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <Pane title="Inspector">
              {view ? <table className="w-full text-[12px]"><tbody>{view.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="px-3 py-1.5 text-muted">{k}</td><td className="px-3 py-1.5 text-right font-mono">{v}</td></tr>)}</tbody></table> : <p className="p-4 text-sm text-muted">Click a byte to decode it.</p>}
            </Pane>
          </div>
        </>
      )}
    </div>
  );
}
