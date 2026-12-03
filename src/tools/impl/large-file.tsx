"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Button, FileDrop, formatBytes, Status, TextInput, Toggle } from "@/components/ui/kit";

const ROW = 20;
const STEP = 256; // keep one offset per 256 lines

export default function LargeFile() {
  const [file, setFile] = useState<File | null>(null);
  const [index, setIndex] = useState<number[]>([]);
  const [lines, setLines] = useState(0);
  const [progress, setProgress] = useState(0);
  const [scroll, setScroll] = useState(0);
  const [visibleLines, setVisibleLines] = useState<{ start: number; text: string[] }>({ start: 0, text: [] });
  const [q, setQ] = useState("");
  const [regex, setRegex] = useState(false);
  const [hits, setHits] = useState<{ line: number; text: string }[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [wrap, setWrap] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef(0);

  async function open(f: File) {
    const token = ++cancel.current;
    setFile(f);
    setIndex([]);
    setLines(0);
    setHits(null);
    setProgress(0);
    const idx = [0];
    let count = 0;
    const CH = 8 << 20;
    for (let off = 0; off < f.size; off += CH) {
      if (token !== cancel.current) return;
      const b = new Uint8Array(await f.slice(off, off + CH).arrayBuffer());
      for (let i = 0; i < b.length; i++) {
        if (b[i] === 10) {
          count++;
          if (count % STEP === 0) idx.push(off + i + 1);
        }
      }
      setProgress(Math.min(1, (off + CH) / f.size));
      if (off === 0) { setIndex([...idx]); setLines(count + 1); }
    }
    setIndex(idx);
    setLines(count + 1);
  }

  const first = Math.max(0, Math.floor(scroll / ROW) - 5);
  const want = 60;
  useEffect(() => {
    if (!file || !index.length) return;
    const block = Math.floor(first / STEP);
    if (block >= index.length) return;
    const start = index[block];
    const endBlock = Math.min(index.length - 1, Math.floor((first + want) / STEP) + 1);
    const end = endBlock > block ? index[endBlock] : Math.min(file.size, start + (2 << 20));
    file.slice(start, Math.max(end, start + 1)).text().then((t) => {
      const all = t.split("\n");
      const skip = first - block * STEP;
      setVisibleLines({ start: first, text: all.slice(skip, skip + want) });
    });
  }, [file, index, first]);

  async function search() {
    if (!file || !q) return;
    setSearching(true);
    const out: { line: number; text: string }[] = [];
    const re = regex ? new RegExp(q, "i") : null;
    const needle = q.toLowerCase();
    const CH = 8 << 20;
    let carry = "";
    let lineNo = 0;
    for (let off = 0; off < file.size && out.length < 2000; off += CH) {
      const t = carry + (await file.slice(off, off + CH).text());
      const parts = t.split("\n");
      carry = off + CH < file.size ? parts.pop()! : "";
      for (const p of parts) {
        lineNo++;
        if (re ? re.test(p) : p.toLowerCase().includes(needle)) out.push({ line: lineNo, text: p.slice(0, 400) });
        if (out.length >= 2000) break;
      }
    }
    if (carry && (re ? re.test(carry) : carry.toLowerCase().includes(needle))) out.push({ line: lineNo + 1, text: carry.slice(0, 400) });
    setHits(out);
    setSearching(false);
  }

  const jump = (line: number) => box.current?.scrollTo({ top: (line - 1) * ROW - 100 });
  const level = (l: string) => (/\b(ERROR|FATAL|SEVERE)\b/.test(l) ? "text-bad" : /\bWARN(ING)?\b/.test(l) ? "text-warn" : /\bDEBUG|TRACE\b/.test(l) ? "text-faint" : "");

  return (
    <div className="space-y-3">
      <FileDrop onFiles={(f) => open(f[0])}><p className="text-sm font-medium">{file ? `${file.name} · ${formatBytes(file.size)} · ${lines.toLocaleString()} lines` : "Drop a large log, CSV or text file (GBs are fine)"}</p><p className="text-xs text-muted">Read in 8 MB chunks; only the visible part is in memory.</p></FileDrop>
      {file && progress < 1 && <div className="h-1.5 overflow-hidden rounded-full bg-surface-3"><div className="h-full bg-accent transition-all" style={{ width: `${progress * 100}%` }} /></div>}
      {file && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="Search the whole file" className="w-72 font-mono" />
            <Toggle checked={regex} onChange={setRegex} label="Regex" />
            <Button size="sm" variant="primary" onClick={search} disabled={searching}>{searching ? "Searching…" : "Search"}</Button>
            <TextInput placeholder="Go to line" className="w-28" onKeyDown={(e) => e.key === "Enter" && jump(+(e.target as HTMLInputElement).value)} />
            <Toggle checked={wrap} onChange={setWrap} label="Wrap" />
          </div>
          {hits && <Status kind={hits.length ? "ok" : "info"}>{hits.length ? `${hits.length >= 2000 ? "2000+" : hits.length} matching lines` : "No matches"}</Status>}
          <div className={clsx("grid gap-3", hits?.length ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" : "")}>
            <div ref={box} onScroll={(e) => setScroll((e.target as HTMLDivElement).scrollTop)} className="h-[600px] overflow-auto rounded-xl border border-border bg-surface font-mono text-[12px]">
              <div style={{ height: lines * ROW, position: "relative", minWidth: "100%" }}>
                {visibleLines.text.map((t, i) => {
                  const n = visibleLines.start + i;
                  return (
                    <div key={n} className={clsx("absolute flex w-full gap-3 px-2 hover:bg-surface-2", wrap ? "" : "whitespace-pre")} style={{ top: n * ROW, height: wrap ? undefined : ROW, lineHeight: `${ROW}px` }}>
                      <span className="w-14 shrink-0 text-right text-faint select-none">{n + 1}</span>
                      <span className={clsx(level(t), wrap && "break-all")}>{t}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            {hits && hits.length > 0 && (
              <div className="h-[600px] overflow-auto rounded-xl border border-border bg-surface font-mono text-[12px]">
                {hits.map((h) => <button key={h.line} onClick={() => jump(h.line)} className="flex w-full gap-2 border-b border-border px-2 py-1 text-left hover:bg-surface-2"><span className="w-14 shrink-0 text-right text-accent">{h.line}</span><span className="truncate">{h.text}</span></button>)}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
