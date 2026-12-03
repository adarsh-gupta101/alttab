"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { detectLevel, LEVEL_CLASS, SAMPLE_APP_LOG, type Level } from "@/lib/logs";
import { Button, FileDrop, Pane, TextArea, TextInput, Toggle, formatBytes } from "@/components/ui/kit";

const LEVELS: Level[] = ["FATAL", "ERROR", "WARN", "INFO", "DEBUG", "TRACE"];
const ROW = 20;

export default function LogViewer() {
  const [text, setText] = usePref("logviewer:text", SAMPLE_APP_LOG);
  const [q, setQ] = useState("");
  const [regex, setRegex] = useState(false);
  const [invert, setInvert] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [group, setGroup] = useState(true);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState(false);
  const [scroll, setScroll] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const d = useDeferredValue(text);
  const dq = useDeferredValue(q);

  /** Lines with levels; stack-trace continuation lines inherit the previous level. */
  const lines = useMemo(() => {
    const out: { n: number; text: string; level: Level; cont: boolean }[] = [];
    let last: Level = "";
    d.split(/\r?\n/).forEach((t, i) => {
      const cont = /^(\s+at |\s+\.\.\.|\s|Caused by:|\w+(\.\w+)+(Exception|Error)\b)/.test(t) && !/^\d{4}-/.test(t);
      const lv = cont && group ? last : detectLevel(t) || (group ? last : "");
      if (!cont) last = lv;
      out.push({ n: i + 1, text: t, level: lv, cont });
    });
    return out;
  }, [d, group]);

  const matcher = useMemo(() => {
    if (!dq) return null;
    try { return regex ? new RegExp(dq, "i") : null; } catch { return null; }
  }, [dq, regex]);
  const shown = useMemo(() => lines.filter((l) => {
    if (off.has(l.level || "OTHER")) return false;
    if (!dq) return true;
    const hit = matcher ? matcher.test(l.text) : l.text.toLowerCase().includes(dq.toLowerCase());
    return invert ? !hit : hit;
  }), [lines, off, dq, matcher, invert]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; lines.forEach((l) => { const k = l.level || "OTHER"; c[k] = (c[k] ?? 0) + 1; }); return c; }, [lines]);

  const H = 560;
  const first = wrap ? 0 : Math.max(0, Math.floor(scroll / ROW) - 10);
  const vis = wrap ? shown.slice(0, 3000) : shown.slice(first, first + Math.ceil(H / ROW) + 20);
  const hl = (t: string) => {
    if (!dq) return t;
    const re = matcher ? new RegExp(matcher.source, "gi") : new RegExp(dq.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const parts: React.ReactNode[] = [];
    let i = 0;
    for (const m of t.matchAll(re)) { if (!m[0]) break; parts.push(t.slice(i, m.index), <mark key={m.index} className="rounded bg-warn/40 text-inherit">{m[0]}</mark>); i = (m.index ?? 0) + m[0].length; }
    parts.push(t.slice(i));
    return parts;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={regex ? "Regex filter…" : "Filter lines…"} className="w-72 font-mono" />
        <Toggle checked={regex} onChange={setRegex} label="Regex" />
        <Toggle checked={invert} onChange={setInvert} label="Exclude" />
        <Toggle checked={wrap} onChange={setWrap} label="Wrap" />
        <Toggle checked={group} onChange={setGroup} label="Group stack traces" />
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => setEdit(!edit)}>{edit ? "Done" : "Paste / edit"}</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[...LEVELS, "OTHER"].map((l) => (
          <button key={l} onClick={() => { const s = new Set(off); if (s.has(l)) s.delete(l); else s.add(l); setOff(s); }} className={clsx("rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition", off.has(l) ? "border-border text-faint line-through" : "border-border-strong bg-surface")}>
            <span className={clsx("mr-1", l === "FATAL" ? "text-bad" : LEVEL_CLASS[l])}>{l}</span>{counts[l] ?? 0}
          </button>
        ))}
        <span className="ml-auto self-center text-[12px] text-muted">{shown.length.toLocaleString()} / {lines.length.toLocaleString()} lines · {formatBytes(d.length)}</span>
      </div>
      {edit ? (
        <Pane title="Log text"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={22} /></Pane>
      ) : (
        <div ref={box} onScroll={(e) => setScroll((e.target as HTMLDivElement).scrollTop)} className="overflow-auto rounded-xl border border-border bg-surface font-mono text-[12px]" style={{ height: H }}>
          <div style={{ height: wrap ? undefined : shown.length * ROW, position: "relative" }}>
            <div style={{ transform: `translateY(${first * ROW}px)` }}>
              {vis.map((l) => (
                <div key={l.n} className={clsx("flex gap-3 px-2 hover:bg-surface-2", !wrap && "h-5 items-center whitespace-pre", l.level === "ERROR" || l.level === "FATAL" ? "bg-bad/5" : l.level === "WARN" ? "bg-warn/5" : "")}>
                  <span className="w-12 shrink-0 text-right text-faint select-none">{l.n}</span>
                  <span className={clsx("w-11 shrink-0 text-[10.5px] font-semibold", l.level === "FATAL" ? "text-bad" : LEVEL_CLASS[l.level])}>{l.cont ? "" : l.level}</span>
                  <span className={clsx(wrap && "break-all whitespace-pre-wrap", l.cont && "text-muted")}>{hl(l.text)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <FileDrop onFiles={async (f) => { setText(await f[0].text()); setEdit(false); }} className="!p-3"><p className="text-[12.5px]">Drop a .log / .txt file (large files stay in memory only)</p></FileDrop>
    </div>
  );
}
