"use client";

import { useDeferredValue, useMemo, useState } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { findTimestamp, SAMPLE_APP_LOG } from "@/lib/logs";
import { CopyButton, FileDrop, Pane, Status, TextArea, Toggle } from "@/components/ui/kit";

type Group = { type: string; message: string; count: number; first: number; last: number; firstTs?: string; lastTs?: string; frame?: string; sample: string };

/** Replace ids, numbers, uuids, hex and quoted values so similar errors group together. */
export function normalize(msg: string) {
  return msg
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<uuid>")
    .replace(/\b0x[0-9a-f]+\b/gi, "<hex>")
    .replace(/\b[0-9a-f]{16,}\b/gi, "<hash>")
    .replace(/\b\d+(\.\d+)?\b/g, "<n>")
    .replace(/(["'])(?:(?!\1).){1,80}\1/g, "$1…$1");
}

const EXC = [
  // Java / Kotlin / Scala / C#: com.foo.BarException: message
  /(?:^|\s|Caused by: )((?:[a-zA-Z_$][\w$]*\.)+[A-Z][\w$]*(?:Exception|Error|Throwable|Fault))(?::\s*(.*))?$/,
  // Python last line of traceback: ValueError: message
  /^([A-Z][A-Za-z]*(?:Error|Exception|Warning|Exit|Interrupt))(?::\s*(.*))?$/,
  // JS: TypeError: x is undefined / Uncaught Error: …
  /(?:Uncaught |Unhandled[\w ]*: )?\b((?:[A-Z][a-z]+)*Error)(?::\s*(.*))$/,
  // Go panic
  /^(panic): (.*)$/,
];

export default function ExceptionCount() {
  const [text, setText] = usePref("exc:text", SAMPLE_APP_LOG);
  const [norm, setNorm] = useState(true);
  const [causes, setCauses] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const d = useDeferredValue(text);
  const groups = useMemo(() => {
    const lines = d.split(/\r?\n/);
    const m = new Map<string, Group>();
    let lastTs: string | undefined;
    lines.forEach((line, i) => {
      const ts = findTimestamp(line);
      if (ts) lastTs = ts.text;
      if (!causes && /^\s*Caused by:/.test(line)) return;
      for (const re of EXC) {
        const x = re.exec(line.trim());
        if (!x) continue;
        const type = x[1];
        const message = (x[2] ?? "").trim();
        const key = `${type}: ${norm ? normalize(message) : message}`;
        let frame: string | undefined;
        for (let j = i + 1; j < Math.min(lines.length, i + 30); j++) {
          const f = /^\s+at ([\w$.<>]+\([^)]*\))|^\s+File "([^"]+)", line (\d+), in (\S+)/.exec(lines[j]);
          if (f) { frame = f[1] ?? `${f[4]} (${f[2]}:${f[3]})`; if (!/^(java|jdk|sun)\./.test(frame)) break; }
        }
        const g = m.get(key);
        if (g) { g.count++; g.last = i + 1; g.lastTs = lastTs; }
        else m.set(key, { type, message: norm ? normalize(message) : message, count: 1, first: i + 1, last: i + 1, firstTs: lastTs, lastTs, frame, sample: lines.slice(i, i + 8).join("\n") });
        break;
      }
    });
    return [...m.values()].sort((a, b) => b.count - a.count);
  }, [d, norm, causes]);
  const total = groups.reduce((a, g) => a + g.count, 0);
  const byType = useMemo(() => { const t = new Map<string, number>(); groups.forEach((g) => t.set(g.type, (t.get(g.type) ?? 0) + g.count)); return [...t].sort((a, b) => b[1] - a[1]); }, [groups]);
  const report = () => groups.map((g) => `${g.count}\t${g.type}: ${g.message}${g.frame ? `\n\tat ${g.frame}` : ""}`).join("\n");
  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-[1fr_300px]">
        <Pane title="Logs (Java, Python, JS, Go, .NET)"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={8} /></Pane>
        <div className="space-y-2">
          <Toggle checked={norm} onChange={setNorm} label="Group similar messages (mask ids & numbers)" />
          <Toggle checked={causes} onChange={setCauses} label="Count “Caused by” separately" />
          <FileDrop onFiles={async (f) => setText((await Promise.all(f.map((x) => x.text()))).join("\n"))} multiple className="!p-3"><p className="text-[12.5px]">Drop log files</p></FileDrop>
          <CopyButton text={report} label="Copy report" />
        </div>
      </div>
      {!groups.length ? <Status kind="ok">No exceptions found.</Status> : <Status kind="info">{total} exception{total > 1 ? "s" : ""} in {groups.length} distinct group{groups.length > 1 ? "s" : ""} · {byType.map(([t, n]) => `${t.split(".").pop()} ×${n}`).join(", ")}</Status>}
      <div className="space-y-2">
        {groups.map((g) => {
          const key = g.type + g.message;
          return (
            <div key={key} className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
              <button onClick={() => setOpen(open === key ? null : key)} className="flex w-full items-start gap-3 p-3 text-left hover:bg-surface-2">
                <span className={clsx("min-w-12 rounded-lg px-2 py-1 text-center text-sm font-bold tabular-nums", g.count / total > 0.3 ? "bg-bad text-white" : "bg-bad/10 text-bad")}>{g.count}×</span>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[13px] font-semibold break-all">{g.type}</div>
                  {g.message && <div className="font-mono text-[12px] break-all text-muted">{g.message}</div>}
                  {g.frame && <div className="mt-0.5 font-mono text-[11px] text-faint">at {g.frame}</div>}
                </div>
                <div className="shrink-0 text-right text-[11px] text-faint">first line {g.first}{g.firstTs ? ` · ${g.firstTs}` : ""}<br />last line {g.last}{g.lastTs ? ` · ${g.lastTs}` : ""}</div>
              </button>
              {open === key && <pre className="overflow-x-auto border-t border-border bg-surface-2 p-3 font-mono text-[11.5px]">{g.sample}</pre>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
