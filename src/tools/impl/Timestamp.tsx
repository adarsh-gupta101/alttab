"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock } from "lucide-react";
import { Button, CopyButton, Pane, Select, Status, TextArea, TextInput } from "@/components/ui/kit";

type Unit = "auto" | "s" | "ms" | "us" | "ns";

function detectUnit(n: string): Exclude<Unit, "auto"> {
  const digits = n.replace(/^-/, "").split(".")[0].length;
  if (digits <= 11) return "s";
  if (digits <= 14) return "ms";
  if (digits <= 17) return "us";
  return "ns";
}

function toMs(raw: string, unit: Unit): number | null {
  const s = raw.trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const u = unit === "auto" ? detectUnit(s) : unit;
  const n = Number(s);
  return u === "s" ? n * 1000 : u === "ms" ? n : u === "us" ? n / 1000 : n / 1e6;
}

function relative(ms: number) {
  const d = ms - Date.now();
  const abs = Math.abs(d);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31536e6], ["month", 2592e6], ["day", 864e5], ["hour", 36e5], ["minute", 6e4], ["second", 1e3]];
  for (const [u, n] of units) if (abs >= n || u === "second") return rtf.format(Math.round(d / n), u);
  return "";
}

const ZONES = ["UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney"];

function rows(ms: number, tz: string): [string, string][] {
  const d = new Date(ms);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...o }).format(d);
  return [
    ["Local", d.toString()],
    [`In ${tz}`, fmt({ dateStyle: "full", timeStyle: "long" })],
    ["ISO 8601 (UTC)", d.toISOString()],
    ["RFC 2822 / HTTP", d.toUTCString()],
    ["Relative", relative(ms)],
    ["Unix seconds", String(Math.floor(ms / 1000))],
    ["Unix milliseconds", String(Math.round(ms))],
    ["Unix microseconds", String(Math.round(ms * 1000))],
    ["Day of year / week", `Day ${Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5)} · ISO week ${isoWeek(d)}`],
  ];
}

function isoWeek(date: Date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - y.getTime()) / 864e5 + 1) / 7);
}

export default function Timestamp() {
  const [now, setNow] = useState(() => Date.now());
  const [ts, setTs] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [unit, setUnit] = useState<Unit>("auto");
  const [dateStr, setDateStr] = useState("");
  const [tz, setTz] = useState("UTC");
  const [batch, setBatch] = useState("1733100000\n1733100000123\n2026-12-02T09:30:00Z");

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const ms = toMs(ts, unit);
  const parsed = useMemo(() => {
    if (!dateStr.trim()) return null;
    const t = Date.parse(dateStr.trim());
    return Number.isNaN(t) ? NaN : t;
  }, [dateStr]);

  const batchOut = useMemo(
    () =>
      batch
        .split("\n")
        .map((l) => {
          const s = l.trim();
          if (!s) return "";
          const m = toMs(s, "auto");
          if (m !== null) return `${s}\t${new Date(m).toISOString()}`;
          const p = Date.parse(s);
          return Number.isNaN(p) ? `${s}\t(unrecognised)` : `${s}\t${Math.floor(p / 1000)}`;
        })
        .join("\n"),
    [batch],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-surface px-4 py-3 shadow-card">
        <Clock className="h-5 w-5 text-accent" />
        <div>
          <div className="text-[11px] font-medium tracking-wide text-faint uppercase">Current Unix time</div>
          <div className="font-mono text-xl font-semibold tabular-nums">{Math.floor(now / 1000)}</div>
        </div>
        <div className="font-mono text-sm text-muted tabular-nums">{now} ms</div>
        <div className="text-sm text-muted">{new Date(now).toISOString()}</div>
        <div className="ml-auto flex gap-1">
          <CopyButton text={String(Math.floor(now / 1000))} label="Copy s" />
          <CopyButton text={String(now)} label="Copy ms" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Timestamp → date">
          <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
            <TextInput value={ts} onChange={(e) => setTs(e.target.value)} className="flex-1 font-mono" placeholder="e.g. 1733100000" />
            <Select value={unit} onChange={setUnit} options={[["auto", "Auto-detect"], ["s", "Seconds"], ["ms", "Milliseconds"], ["us", "Microseconds"], ["ns", "Nanoseconds"]]} />
            <Button size="sm" onClick={() => setTs(String(Math.floor(Date.now() / 1000)))}>Now</Button>
          </div>
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Select label="Time zone" value={tz} onChange={setTz} options={ZONES.map((z) => [z, z] as [string, string])} />
            {unit === "auto" && ms !== null && <span className="text-xs text-faint">Detected: {({ s: "seconds", ms: "milliseconds", us: "microseconds", ns: "nanoseconds" } as const)[detectUnit(ts.trim())]}</span>}
          </div>
          {ms === null ? (
            <p className="p-4 text-sm text-muted">Enter a numeric timestamp.</p>
          ) : (
            <Table rows={rows(ms, tz)} />
          )}
        </Pane>
        <Pane title="Date → timestamp">
          <div className="flex gap-2 border-b border-border p-3">
            <TextInput value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="flex-1 font-mono" placeholder="2026-12-02 09:30, ISO 8601 or RFC 2822" />
            <input
              type="datetime-local"
              onChange={(e) => setDateStr(e.target.value)}
              className="h-8.5 rounded-lg border border-border bg-surface px-2 text-[13px]"
              aria-label="Pick a date"
            />
          </div>
          {parsed === null ? (
            <p className="p-4 text-sm text-muted">Type a date in almost any format, or pick one. Dates without a zone use your local time.</p>
          ) : Number.isNaN(parsed) ? (
            <div className="p-3">
              <Status kind="error">Couldn&apos;t parse that date. Try ISO format like 2026-12-02T09:30:00Z.</Status>
            </div>
          ) : (
            <Table rows={rows(parsed, tz)} />
          )}
        </Pane>
      </div>

      <Pane title="Batch convert (one per line, timestamps or dates)" actions={<CopyButton text={batchOut} />}>
        <div className="grid lg:grid-cols-2">
          <TextArea value={batch} onChange={(e) => setBatch(e.target.value)} rows={7} className="border-b border-border lg:border-r lg:border-b-0" />
          <pre className="overflow-auto p-3.5 font-mono text-[13px] leading-relaxed text-muted">{batchOut}</pre>
        </div>
      </Pane>
    </div>
  );
}

function Table({ rows }: { rows: [string, string][] }) {
  return (
    <table className="w-full text-[13px]">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="group border-b border-border last:border-0">
            <td className="w-44 px-3.5 py-2 text-muted">{k}</td>
            <td className="px-3.5 py-2 font-mono text-[12.5px] break-all">{v}</td>
            <td className="w-10 pr-1 opacity-0 group-hover:opacity-100">
              <CopyButton text={v} label="" />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
