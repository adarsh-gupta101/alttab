"use client";

import { useMemo } from "react";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Status, TextInput } from "@/components/ui/kit";

const UNITS: [string, number, RegExp][] = [
  ["y", 31536000000, /^(y|yr|yrs|years?)$/],
  ["mo", 2592000000, /^(mo|mos|months?)$/],
  ["w", 604800000, /^(w|wk|wks|weeks?)$/],
  ["d", 86400000, /^(d|days?)$/],
  ["h", 3600000, /^(h|hr|hrs|hours?)$/],
  ["m", 60000, /^(m|min|mins|minutes?)$/],
  ["s", 1000, /^(s|sec|secs|seconds?)$/],
  ["ms", 1, /^(ms|msec|millis(econds?)?)$/],
  ["µs", 0.001, /^(us|µs|micros(econds?)?)$/],
  ["ns", 0.000001, /^(ns|nanos(econds?)?)$/],
];

/** Parses ISO-8601 (P1DT2H), Go/humantime (1h30m), clock (01:30:00), "2 days 3 hours", or plain ms. */
export function parseDuration(s: string): number {
  const t = s.trim();
  if (!t) return NaN;
  const iso = /^(-)?P(?:(\d+(?:[.,]\d+)?)Y)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i.exec(t);
  if (iso && t.length > 1) {
    const n = (i: number) => parseFloat((iso[i] ?? "0").replace(",", "."));
    const v = n(2) * 31536000000 + n(3) * 2592000000 + n(4) * 604800000 + n(5) * 86400000 + n(6) * 3600000 + n(7) * 60000 + n(8) * 1000;
    return iso[1] ? -v : v;
  }
  const clock = /^(-)?(?:(\d+)[.:])?(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d+))?$|^(-)?(\d+):(\d{2})(?:\.(\d+))?$/.exec(t);
  if (clock) {
    if (clock[3] !== undefined) return (clock[1] ? -1 : 1) * ((+(clock[2] ?? 0)) * 86400000 + +clock[3] * 3600000 + +clock[4] * 60000 + +clock[5] * 1000 + (clock[6] ? +`0.${clock[6]}` * 1000 : 0));
    return (clock[7] ? -1 : 1) * (+clock[8] * 60000 + +clock[9] * 1000 + (clock[10] ? +`0.${clock[10]}` * 1000 : 0));
  }
  if (/^-?\d+(\.\d+)?$/.test(t)) return parseFloat(t);
  let total = 0, any = false;
  const neg = t.startsWith("-");
  for (const m of t.replace(/^-/, "").matchAll(/(\d+(?:\.\d+)?)\s*([a-zµ]+)/gi)) {
    const u = UNITS.find((x) => x[2].test(m[2].toLowerCase()));
    if (!u) return NaN;
    total += parseFloat(m[1]) * u[1];
    any = true;
  }
  return any ? (neg ? -total : total) : NaN;
}

function breakdown(ms: number, units: string[]) {
  let rest = Math.abs(ms);
  const parts: string[] = [];
  for (const [u, size] of UNITS.filter((x) => units.includes(x[0]))) {
    const n = Math.floor(rest / size + 1e-9);
    if (n) { parts.push(`${n}${u}`); rest -= n * size; }
  }
  return (ms < 0 ? "-" : "") + (parts.join(" ") || "0s");
}

function isoDur(ms: number) {
  let r = Math.abs(ms);
  const d = Math.floor(r / 86400000); r -= d * 86400000;
  const h = Math.floor(r / 3600000); r -= h * 3600000;
  const m = Math.floor(r / 60000); r -= m * 60000;
  const s = +(r / 1000).toFixed(3);
  return `${ms < 0 ? "-" : ""}P${d ? `${d}D` : ""}${h || m || s ? "T" : ""}${h ? `${h}H` : ""}${m ? `${m}M` : ""}${s ? `${s}S` : ""}` || "PT0S";
}

export default function Duration() {
  const [input, setInput] = usePref("duration:in", "1d 4h 30m 15s");
  const ms = useMemo(() => parseDuration(input), [input]);
  const ok = !Number.isNaN(ms);
  const abs = Math.abs(ms);
  const hms = `${ms < 0 ? "-" : ""}${String(Math.floor(abs / 3600000)).padStart(2, "0")}:${String(Math.floor((abs % 3600000) / 60000)).padStart(2, "0")}:${String(Math.floor((abs % 60000) / 1000)).padStart(2, "0")}${abs % 1000 ? `.${String(Math.round(abs % 1000)).padStart(3, "0")}` : ""}`;
  const human = ok ? breakdown(ms, ["y", "mo", "w", "d", "h", "m", "s", "ms"]).replace(/(\d+)(y|mo|w|d|h|m|s|ms)/g, (_, n, u) => `${n} ${{ y: "year", mo: "month", w: "week", d: "day", h: "hour", m: "minute", s: "second", ms: "millisecond" }[u as string]}${n === "1" ? "" : "s"}`) : "";
  const rows: [string, string][] = ok ? [
    ["Human", human],
    ["Compact (Go / humantime)", breakdown(ms, ["d", "h", "m", "s", "ms"])],
    ["Go time.Duration", breakdown(ms, ["h", "m", "s", "ms"]).replace(/ /g, "")],
    ["ISO 8601", isoDur(ms)],
    ["Clock hh:mm:ss", hms],
    ["Milliseconds", String(ms)],
    ["Seconds", String(ms / 1000)],
    ["Minutes", String(+(ms / 60000).toFixed(6))],
    ["Hours", String(+(ms / 3600000).toFixed(6))],
    ["Days", String(+(ms / 86400000).toFixed(6))],
    ["Weeks", String(+(ms / 604800000).toFixed(6))],
    ["Nanoseconds", (BigInt(Math.round(ms * 1000)) * 1000n).toString()],
    ["Kubernetes / Prometheus", breakdown(ms, ["d", "h", "m", "s", "ms"]).replace(/ /g, "")],
    ["Java Duration.parse", `${ms < 0 ? "-" : ""}PT${Math.floor(abs / 3600000) ? `${Math.floor(abs / 3600000)}H` : ""}${Math.floor((abs % 3600000) / 60000) ? `${Math.floor((abs % 3600000) / 60000)}M` : ""}${+((abs % 60000) / 1000).toFixed(3) || !abs ? `${+((abs % 60000) / 1000).toFixed(3)}S` : ""}`],
  ] : [];
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
        <TextInput value={input} onChange={(e) => setInput(e.target.value)} className="w-full font-mono !text-lg" placeholder="1h30m · PT1H30M · 01:30:00 · 90 minutes · 5400000" />
        <div className="mt-2 flex flex-wrap gap-1.5">{["1h30m", "PT2H45M", "3 days 4 hours", "01:02:03.500", "86400000", "2w", "1.5h", "P1Y2M10DT2H30M"].map((x) => <button key={x} onClick={() => setInput(x)} className="rounded-md border border-border px-2 py-0.5 font-mono text-[11.5px] text-muted hover:border-accent hover:text-accent">{x}</button>)}</div>
      </div>
      {!ok ? <Status kind="error">Couldn&apos;t parse that duration.</Status> : (
        <Pane title="Conversions">
          <table className="w-full text-[13px]"><tbody>{rows.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-56 px-3.5 py-2 text-muted">{k}</td><td className="px-3 py-2 font-mono">{v}</td><td className="w-10 pr-3"><CopyButton text={v} label="" /></td></tr>)}</tbody></table>
        </Pane>
      )}
      <p className="text-xs text-faint">Months are 30 days and years are 365 days when converting to fixed units.</p>
    </div>
  );
}
