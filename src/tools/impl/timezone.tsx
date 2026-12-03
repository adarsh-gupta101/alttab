"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, Select, TextInput } from "@/components/ui/kit";

const ALL_ZONES: string[] = (() => { try { return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone"); } catch { return ["UTC", "America/New_York", "Europe/London", "Asia/Kolkata", "Asia/Tokyo"]; } })();
const local = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Offset of `tz` at instant `ms`, in minutes. */
function offset(tz: string, ms: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(ms).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000) / 60000);
}
/** Interpret a wall-clock "YYYY-MM-DDTHH:mm" as local time in `tz`. */
function fromWall(wall: string, tz: string) {
  const guess = Date.parse(wall + ":00Z");
  if (Number.isNaN(guess)) return NaN;
  let ms = guess - offset(tz, guess) * 60000;
  ms = guess - offset(tz, ms) * 60000;
  return ms;
}
const fmtOff = (m: number) => `UTC${m >= 0 ? "+" : "−"}${String(Math.floor(Math.abs(m) / 60)).padStart(2, "0")}:${String(Math.abs(m) % 60).padStart(2, "0")}`;
const wallOf = (ms: number, tz: string) => { const o = offset(tz, ms); return new Date(ms + o * 60000).toISOString().slice(0, 16); };

export default function Timezone() {
  const [zones, setZones] = usePref("tz:zones", "America/Los_Angeles,America/New_York,Europe/London,Europe/Berlin,Asia/Kolkata,Asia/Tokyo,Australia/Sydney");
  const [baseTz, setBaseTz] = useState("UTC");
  const [instant, setInstant] = useState<number | null>(null);
  const [live, setLive] = useState(true);
  const [now, setNow] = useState(0);
  const [add, setAdd] = useState("");
  useEffect(() => { setBaseTz(local()); setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ms = live || instant === null ? now : instant;
  const list = useMemo(() => [...new Set([baseTz, ...zones.split(",").filter(Boolean)])], [zones, baseTz]);
  const matches = add ? ALL_ZONES.filter((z) => z.toLowerCase().replace(/_/g, " ").includes(add.toLowerCase())).slice(0, 8) : [];
  if (!now) return null;
  const hourOf = (tz: string, h: number) => { const t = ms - (ms % 3600000) + (h - 12) * 3600000; return { h: +new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(t), t }; };
  const summary = list.map((tz) => `${tz.split("/").pop()!.replace(/_/g, " ")}: ${new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }).format(ms)}`).join("\n");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-3 shadow-card">
        <label className="text-[12px] text-muted">Time<input type="datetime-local" value={wallOf(ms, baseTz)} onChange={(e) => { setLive(false); setInstant(fromWall(e.target.value, baseTz)); }} className="mt-1 block h-9 rounded-lg border border-border bg-surface-2 px-2 text-sm text-fg" /></label>
        <Select label="in zone" value={baseTz} onChange={setBaseTz} options={ALL_ZONES.map((z) => [z, z] as const)} />
        <Button size="sm" variant={live ? "primary" : "secondary"} onClick={() => setLive(true)}>Now</Button>
        <div className="relative">
          <TextInput value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add a city or zone…" className="w-56" />
          {matches.length > 0 && <div className="absolute z-20 mt-1 w-64 overflow-hidden rounded-lg border border-border bg-surface shadow-pop">{matches.map((z) => <button key={z} onClick={() => { setZones([...list.slice(1), z].join(",")); setAdd(""); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-surface-2"><Plus className="h-3.5 w-3.5 text-faint" />{z}</button>)}</div>}
        </div>
        <div className="ml-auto"><CopyButton text={summary} label="Copy times" /></div>
      </div>
      <div className="space-y-2">
        {list.map((tz) => {
          const off = offset(tz, ms);
          const d = new Date(ms);
          const date = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(d);
          const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: live ? "2-digit" : undefined, hourCycle: "h23" }).format(d);
          const name = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "long" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value;
          const diff = (off - offset(baseTz, ms)) / 60;
          return (
            <div key={tz} className="rounded-xl border border-border bg-surface p-3 shadow-card">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-48">
                  <div className="font-semibold">{tz.split("/").pop()!.replace(/_/g, " ")}{tz === baseTz && <span className="ml-2 rounded bg-accent-soft px-1.5 text-[10px] text-accent">base</span>}</div>
                  <div className="text-[11.5px] text-faint">{tz} · {name} · {fmtOff(off)}</div>
                </div>
                <div className="font-mono text-2xl font-semibold tabular-nums">{time}</div>
                <div className="text-sm text-muted">{date}{diff !== 0 && <span className="ml-2 text-faint">{diff > 0 ? "+" : ""}{diff}h</span>}</div>
                {tz !== baseTz && <button onClick={() => setZones(list.filter((z) => z !== tz && z !== baseTz).join(","))} className="ml-auto text-faint hover:text-bad"><X className="h-4 w-4" /></button>}
              </div>
              <div className="mt-2 grid grid-cols-24 gap-px overflow-hidden rounded-md" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}>
                {Array.from({ length: 24 }, (_, i) => { const { h, t } = hourOf(tz, i); return <button key={i} onClick={() => { setLive(false); setInstant(t); }} title={new Date(t).toUTCString()} className={clsx("h-6 text-[9.5px] tabular-nums", i === 12 ? "bg-accent text-white" : h >= 9 && h < 18 ? "bg-ok/20" : h >= 7 && h < 22 ? "bg-surface-3" : "bg-surface-2 text-faint")}>{h}</button>; })}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-faint">Uses your browser&apos;s IANA time-zone database, so DST changes are handled. Green = 9–18 working hours. Click an hour to plan a meeting.</p>
    </div>
  );
}
