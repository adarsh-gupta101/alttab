"use client";

import { useDeferredValue, useMemo, useState } from "react";
import clsx from "clsx";
import { diffLines, diffWordsWithSpace, createTwoFilesPatch, type Change } from "diff";
import { ArrowLeftRight } from "lucide-react";
import { usePref } from "@/lib/storage";
import type { ToolProps } from "..";
import { Button, CopyButton, DownloadButton, Pane, Segmented, TextArea, Toggle, Toolbar } from "@/components/ui/kit";

const A = `server:
  host: 0.0.0.0
  port: 8080
  timeout: 30s
database:
  url: postgres://localhost/app
  pool: 10
logging: info`;
const B = `server:
  host: 0.0.0.0
  port: 9090
  timeout: 30s
  tls: true
database:
  url: postgres://db.internal/app
  pool: 20
logging: debug`;

interface Row {
  left?: { n: number; text: string; type: "del" | "same" };
  right?: { n: number; text: string; type: "add" | "same" };
  pair?: boolean;
}

function buildRows(changes: Change[]): Row[] {
  const rows: Row[] = [];
  let ln = 1;
  let rn = 1;
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    const lines = c.value.replace(/\n$/, "").split("\n");
    if (!c.added && !c.removed) {
      for (const l of lines) rows.push({ left: { n: ln++, text: l, type: "same" }, right: { n: rn++, text: l, type: "same" } });
    } else if (c.removed) {
      const next = changes[i + 1];
      const add = next?.added ? next.value.replace(/\n$/, "").split("\n") : [];
      const max = Math.max(lines.length, add.length);
      for (let k = 0; k < max; k++)
        rows.push({
          left: k < lines.length ? { n: ln++, text: lines[k], type: "del" } : undefined,
          right: k < add.length ? { n: rn++, text: add[k], type: "add" } : undefined,
          pair: k < lines.length && k < add.length,
        });
      if (next?.added) i++;
    } else {
      for (const l of lines) rows.push({ right: { n: rn++, text: l, type: "add" } });
    }
  }
  return rows;
}

function WordDiff({ a, b, side }: { a: string; b: string; side: "left" | "right" }) {
  const parts = diffWordsWithSpace(a, b);
  return (
    <>
      {parts.map((p, i) =>
        p.added ? (side === "right" ? <span key={i} className="rounded-sm bg-ok/30">{p.value}</span> : null) : p.removed ? (side === "left" ? <span key={i} className="rounded-sm bg-bad/30">{p.value}</span> : null) : <span key={i}>{p.value}</span>,
      )}
    </>
  );
}

const LA = `2026-12-01 10:00:01.123 INFO  [main] c.a.App - Starting app v1.4.2 pid=4121
2026-12-01 10:00:02.456 INFO  [main] c.a.Db - Connected to postgres in 120ms
2026-12-01 10:00:03.001 INFO  [http-nio-8080-exec-1] c.a.Api - GET /health 200 3ms
2026-12-01 10:00:04.777 INFO  [main] c.a.App - Ready`;
const LB = `2026-12-02 09:30:11.020 INFO  [main] c.a.App - Starting app v1.4.3 pid=7310
2026-12-02 09:30:12.900 INFO  [main] c.a.Db - Connected to postgres in 940ms
2026-12-02 09:30:13.310 WARN  [main] c.a.Cache - Redis unavailable, falling back to memory
2026-12-02 09:30:14.002 INFO  [http-nio-8080-exec-7] c.a.Api - GET /health 200 5ms
2026-12-02 09:30:15.120 INFO  [main] c.a.App - Ready`;

/** Strip volatile parts of log lines so only meaningful changes remain. */
function normalizeLog(s: string, o: { ts: boolean; threads: boolean; numbers: boolean; ids: boolean }) {
  return s
    .split("\n")
    .map((l) => {
      let x = l;
      if (o.ts) x = x.replace(/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/g, "<ts>").replace(/\b\d{2}:\d{2}:\d{2}(?:[.,]\d+)?\b/g, "<time>").replace(/\b1[6-9]\d{8}(\d{3})?\b/g, "<epoch>");
      if (o.threads) x = x.replace(/\[[^\]]*(?:thread|exec|pool|worker|nio)[^\]]*\]/gi, "[<thread>]").replace(/\b(?:pid|tid|thread)[=:]\s*\d+/gi, (m) => m.replace(/\d+/, "<n>"));
      if (o.ids) x = x.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<uuid>").replace(/\b[0-9a-f]{16,}\b/gi, "<hex>");
      if (o.numbers) x = x.replace(/\b\d+(?:\.\d+)?(ms|s|kb|mb)?\b/gi, "<n>$1");
      return x;
    })
    .join("\n");
}

export default function TextDiff({ preset }: ToolProps) {
  const isLog = !!preset?.log;
  const [a, setA] = usePref(isLog ? "logdiff:a" : "diff:a", isLog ? LA : A);
  const [b, setB] = usePref(isLog ? "logdiff:b" : "diff:b", isLog ? LB : B);
  const [norm, setNorm] = useState({ ts: true, threads: true, numbers: false, ids: true });
  const [view, setView] = useState<"split" | "inline">("split");
  const [ignoreWs, setIgnoreWs] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const rawA = useDeferredValue(a);
  const rawB = useDeferredValue(b);
  const da = isLog ? normalizeLog(rawA, norm) : rawA;
  const db = isLog ? normalizeLog(rawB, norm) : rawB;

  const changes = useMemo(() => diffLines(ignoreCase ? da.toLowerCase() : da, ignoreCase ? db.toLowerCase() : db, { ignoreWhitespace: ignoreWs }), [da, db, ignoreWs, ignoreCase]);
  const rows = useMemo(() => buildRows(changes), [changes]);
  const stats = useMemo(() => {
    let add = 0, del = 0;
    for (const c of changes) {
      const n = c.count ?? c.value.split("\n").length - 1;
      if (c.added) add += n;
      else if (c.removed) del += n;
    }
    return { add, del };
  }, [changes]);
  const patch = useMemo(() => createTwoFilesPatch("original", "changed", da, db), [da, db]);

  const shown = onlyChanges ? rows.filter((r, i) => rows.slice(Math.max(0, i - 2), i + 3).some((x) => x.left?.type === "del" || x.right?.type === "add")) : rows;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Original" actions={<span className="pr-2 text-[11px] text-faint">{a.split("\n").length} lines</span>}>
          <TextArea value={a} onChange={(e) => setA(e.target.value)} rows={10} placeholder="Paste the original text" />
        </Pane>
        <Pane title="Changed" actions={<span className="pr-2 text-[11px] text-faint">{b.split("\n").length} lines</span>}>
          <TextArea value={b} onChange={(e) => setB(e.target.value)} rows={10} placeholder="Paste the changed text" />
        </Pane>
      </div>

      <Toolbar className="!mb-0">
        <Segmented value={view} onChange={setView} options={[["split", "Side by side"], ["inline", "Inline"]]} />
        <Toggle checked={ignoreWs} onChange={setIgnoreWs} label="Ignore whitespace" />
        <Toggle checked={ignoreCase} onChange={setIgnoreCase} label="Ignore case" />
        <Toggle checked={onlyChanges} onChange={setOnlyChanges} label="Only changes" />
        {isLog && (
          <>
            <Toggle checked={norm.ts} onChange={(v) => setNorm({ ...norm, ts: v })} label="Ignore timestamps" />
            <Toggle checked={norm.threads} onChange={(v) => setNorm({ ...norm, threads: v })} label="Ignore thread names / PIDs" />
            <Toggle checked={norm.ids} onChange={(v) => setNorm({ ...norm, ids: v })} label="Ignore UUIDs & hex IDs" />
            <Toggle checked={norm.numbers} onChange={(v) => setNorm({ ...norm, numbers: v })} label="Ignore all numbers" />
          </>
        )}
        <Button size="sm" variant="ghost" onClick={() => { setA(b); setB(a); }}>
          <ArrowLeftRight className="h-3.5 w-3.5" /> Swap
        </Button>
        <span className="ml-auto text-sm">
          <span className="font-semibold text-ok">+{stats.add}</span> <span className="font-semibold text-bad">−{stats.del}</span>
        </span>
      </Toolbar>

      <Pane title="Differences" actions={<><CopyButton text={patch} label="Copy patch" /><DownloadButton data={patch} filename="changes.patch" label=".patch" /></>}>
        {stats.add + stats.del === 0 ? (
          <p className="p-8 text-center text-sm text-muted">The two texts are identical{ignoreWs || ignoreCase ? " (with the current ignore options)" : ""}.</p>
        ) : view === "split" ? (
          <div className="overflow-x-auto font-mono text-[12.5px] leading-6">
            <table className="w-full border-collapse">
              <tbody>
                {shown.map((r, i) => (
                  <tr key={i}>
                    <td className="w-10 border-r border-border px-2 text-right text-faint select-none">{r.left?.n}</td>
                    <td className={clsx("w-1/2 px-3 whitespace-pre-wrap break-all", r.left?.type === "del" && "bg-bad/10", !r.left && "bg-surface-2")}>
                      {r.left && (r.pair && r.right ? <WordDiff a={r.left.text} b={r.right.text} side="left" /> : r.left.text)}
                    </td>
                    <td className="w-10 border-x border-border px-2 text-right text-faint select-none">{r.right?.n}</td>
                    <td className={clsx("w-1/2 px-3 whitespace-pre-wrap break-all", r.right?.type === "add" && "bg-ok/10", !r.right && "bg-surface-2")}>
                      {r.right && (r.pair && r.left ? <WordDiff a={r.left.text} b={r.right.text} side="right" /> : r.right.text)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="font-mono text-[12.5px] leading-6">
            {changes.flatMap((c, ci) =>
              c.value
                .replace(/\n$/, "")
                .split("\n")
                .map((l, li) => (
                  <div key={`${ci}-${li}`} className={clsx("px-3 whitespace-pre-wrap break-all", c.added && "bg-ok/10", c.removed && "bg-bad/10")}>
                    <span className={clsx("mr-3 inline-block w-3 select-none", c.added ? "text-ok" : c.removed ? "text-bad" : "text-faint")}>{c.added ? "+" : c.removed ? "−" : " "}</span>
                    {l}
                  </div>
                )),
            )}
          </div>
        )}
      </Pane>
    </div>
  );
}
