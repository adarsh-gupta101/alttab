"use client";

import { useMemo, useState } from "react";
import cronstrue from "cronstrue";
import { CronExpressionParser } from "cron-parser";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Select, Status, TextInput } from "@/components/ui/kit";

const PRESETS: [string, string][] = [
  ["* * * * *", "Every minute"],
  ["*/5 * * * *", "Every 5 minutes"],
  ["0 * * * *", "Every hour"],
  ["0 9 * * 1-5", "9:00 on weekdays"],
  ["30 9 * * 1-5", "9:30 on weekdays"],
  ["0 0 * * *", "Every day at midnight"],
  ["0 0 * * 0", "Every Sunday at midnight"],
  ["0 0 1 * *", "First day of every month"],
  ["0 0 1 1 *", "Every 1 January"],
  ["0 */6 * * *", "Every 6 hours"],
  ["15 2 * * 6", "Saturdays at 02:15"],
  ["0 0 L * *", "Last day of the month"],
];

const FIELDS = [
  { name: "Minute", range: "0-59", hint: "*  */15  0,30  5-10" },
  { name: "Hour", range: "0-23", hint: "*  9  9-17  */2" },
  { name: "Day of month", range: "1-31", hint: "*  1  1,15  L" },
  { name: "Month", range: "1-12 or JAN-DEC", hint: "*  1  JAN-MAR" },
  { name: "Day of week", range: "0-6 or SUN-SAT", hint: "*  1-5  MON,WED" },
];

const ZONES = ["Local", "UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];

export default function Cron({ preset }: ToolProps) {
  const [expr, setExpr] = usePref("cron:expr", "30 9 * * 1-5");
  const [tz, setTz] = useState("Local");
  const build = preset?.mode === "build";

  const parts = expr.trim().split(/\s+/);
  const has5 = parts.length === 5 || parts.length === 6;
  const offset = parts.length === 6 ? 1 : 0;

  const result = useMemo(() => {
    const e = expr.trim();
    if (!e) return null;
    try {
      const human = cronstrue.toString(e, { use24HourTimeFormat: true, verbose: true });
      const it = CronExpressionParser.parse(e, { tz: tz === "Local" ? undefined : tz });
      const next: Date[] = [];
      for (let i = 0; i < 10; i++) next.push(it.next().toDate());
      return { human, next, error: "" };
    } catch (err) {
      return { human: "", next: [], error: String((err as Error).message ?? err) };
    }
  }, [expr, tz]);

  function setField(i: number, v: string) {
    const p = [...(has5 ? parts : ["*", "*", "*", "*", "*"])];
    p[i + offset] = v.replace(/\s+/g, "") || "*";
    setExpr(p.join(" "));
  }

  const fmt = (d: Date) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: tz === "Local" ? undefined : tz, weekday: "short", year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: parts.length === 6 ? "2-digit" : undefined, timeZoneName: "short" }).format(d);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <TextInput value={expr} onChange={(e) => setExpr(e.target.value)} className="h-12 min-w-[240px] flex-1 text-center font-mono !text-xl tracking-[0.2em]" spellCheck={false} />
          <CopyButton text={expr} size="md" />
        </div>
        {result?.human && <p className="mt-4 text-center text-xl font-semibold tracking-tight text-accent sm:text-2xl">“{result.human}”</p>}
        {result?.error && <Status kind="error">{result.error}</Status>}

        <div className="mt-5 grid grid-cols-5 gap-2">
          {FIELDS.map((f, i) => (
            <div key={f.name} className="text-center">
              <input
                value={has5 ? parts[i + offset] ?? "" : ""}
                onChange={(e) => setField(i, e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface-2 text-center font-mono text-[15px] outline-none focus:border-accent"
                spellCheck={false}
              />
              <div className="mt-1.5 text-[11.5px] font-medium">{f.name}</div>
              <div className="text-[10.5px] text-faint">{f.range}</div>
              {build && <div className="mt-0.5 hidden font-mono text-[10px] text-faint sm:block">{f.hint}</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Pane title="Next 10 runs" actions={<Select value={tz} onChange={setTz} options={ZONES.map((z) => [z, z] as [string, string])} className="scale-90" />}>
          <ol className="divide-y divide-border">
            {result?.next.map((d, i) => (
              <li key={i} className="flex items-center gap-3 px-3.5 py-2 text-[13px]">
                <span className="w-5 text-[11px] text-faint tabular-nums">{i + 1}</span>
                <span className="font-mono">{fmt(d)}</span>
              </li>
            ))}
          </ol>
        </Pane>
        <Pane title="Common schedules">
          <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2">
            {PRESETS.map(([e, label]) => (
              <button key={e} onClick={() => setExpr(e)} className="flex items-center justify-between gap-2 bg-surface px-3.5 py-2.5 text-left text-[13px] transition hover:bg-surface-2">
                <span>{label}</span>
                <code className="font-mono text-[12px] text-muted">{e}</code>
              </button>
            ))}
          </div>
        </Pane>
      </div>

      <Pane title="Syntax">
        <div className="grid gap-x-8 gap-y-1.5 p-4 text-[13px] sm:grid-cols-2">
          {[
            ["*", "any value"],
            [",", "list: 1,15 means the 1st and the 15th"],
            ["-", "range: 1-5 means Monday to Friday"],
            ["/", "step: */15 means every 15"],
            ["L", "last (day of month or weekday)"],
            ["6 fields", "an extra leading field is seconds (Quartz / Spring style)"],
          ].map(([k, v]) => (
            <div key={k} className="flex gap-3">
              <code className="w-16 shrink-0 font-mono text-accent">{k}</code>
              <span className="text-muted">{v}</span>
            </div>
          ))}
        </div>
      </Pane>
    </div>
  );
}
