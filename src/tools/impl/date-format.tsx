"use client";

import { useEffect, useMemo, useState } from "react";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, TextInput } from "@/components/ui/kit";

/** Token table: [token, description, moment/dayjs, strftime, Java, .NET, Go] */
const TOKENS: [string, string, (d: Date) => string, string, string, string, string][] = [
  ["YYYY", "4-digit year", (d) => String(d.getFullYear()), "%Y", "yyyy", "yyyy", "2006"],
  ["YY", "2-digit year", (d) => String(d.getFullYear()).slice(-2), "%y", "yy", "yy", "06"],
  ["MMMM", "Month name", (d) => d.toLocaleString("en-US", { month: "long" }), "%B", "MMMM", "MMMM", "January"],
  ["MMM", "Short month", (d) => d.toLocaleString("en-US", { month: "short" }), "%b", "MMM", "MMM", "Jan"],
  ["MM", "Month 01-12", (d) => p2(d.getMonth() + 1), "%m", "MM", "MM", "01"],
  ["M", "Month 1-12", (d) => String(d.getMonth() + 1), "%-m", "M", "M", "1"],
  ["DD", "Day 01-31", (d) => p2(d.getDate()), "%d", "dd", "dd", "02"],
  ["D", "Day 1-31", (d) => String(d.getDate()), "%-d", "d", "d", "2"],
  ["dddd", "Weekday", (d) => d.toLocaleString("en-US", { weekday: "long" }), "%A", "EEEE", "dddd", "Monday"],
  ["ddd", "Short weekday", (d) => d.toLocaleString("en-US", { weekday: "short" }), "%a", "EEE", "ddd", "Mon"],
  ["HH", "Hour 00-23", (d) => p2(d.getHours()), "%H", "HH", "HH", "15"],
  ["H", "Hour 0-23", (d) => String(d.getHours()), "%-H", "H", "H", "15"],
  ["hh", "Hour 01-12", (d) => p2(d.getHours() % 12 || 12), "%I", "hh", "hh", "03"],
  ["h", "Hour 1-12", (d) => String(d.getHours() % 12 || 12), "%-I", "h", "h", "3"],
  ["mm", "Minute", (d) => p2(d.getMinutes()), "%M", "mm", "mm", "04"],
  ["ss", "Second", (d) => p2(d.getSeconds()), "%S", "ss", "ss", "05"],
  ["SSS", "Milliseconds", (d) => String(d.getMilliseconds()).padStart(3, "0"), "%f", "SSS", "fff", ".000"],
  ["A", "AM/PM", (d) => (d.getHours() < 12 ? "AM" : "PM"), "%p", "a", "tt", "PM"],
  ["Z", "Offset +05:30", (d) => off(d, ":"), "%:z", "XXX", "zzz", "-07:00"],
  ["ZZ", "Offset +0530", (d) => off(d, ""), "%z", "Z", "zzz", "-0700"],
  ["Do", "Ordinal day", (d) => ord(d.getDate()), "", "", "", ""],
  ["Q", "Quarter", (d) => String(Math.floor(d.getMonth() / 3) + 1), "", "", "", ""],
  ["X", "Unix seconds", (d) => String(Math.floor(d.getTime() / 1000)), "%s", "", "", ""],
  ["x", "Unix ms", (d) => String(d.getTime()), "", "", "", ""],
];
function p2(n: number) { return String(n).padStart(2, "0"); }
function off(d: Date, sep: string) { const o = -d.getTimezoneOffset(); return `${o >= 0 ? "+" : "-"}${p2(Math.floor(Math.abs(o) / 60))}${sep}${p2(Math.abs(o) % 60)}`; }
function ord(n: number) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

const ORDER = [...TOKENS].sort((a, b) => b[0].length - a[0].length);
/** Split a moment-style pattern into tokens and literals ([...] escapes). */
function tokenize(fmt: string) {
  const out: ({ t: (typeof TOKENS)[number] } | { lit: string })[] = [];
  for (let i = 0; i < fmt.length;) {
    if (fmt[i] === "[") { const j = fmt.indexOf("]", i); out.push({ lit: fmt.slice(i + 1, j < 0 ? undefined : j) }); i = j < 0 ? fmt.length : j + 1; continue; }
    const t = ORDER.find((x) => fmt.startsWith(x[0], i));
    if (t) { out.push({ t }); i += t[0].length; } else { const last = out[out.length - 1]; if (last && "lit" in last) last.lit += fmt[i]; else out.push({ lit: fmt[i] }); i++; }
  }
  return out;
}

const PRESETS = ["YYYY-MM-DD", "YYYY-MM-DDTHH:mm:ss.SSSZ", "DD/MM/YYYY HH:mm", "MM/DD/YYYY h:mm A", "dddd, MMMM Do YYYY", "ddd, DD MMM YYYY HH:mm:ss ZZ", "YYYYMMDD[_]HHmmss", "[Q]Q YYYY", "HH:mm:ss"];

export default function DateFormat() {
  const [fmt, setFmt] = usePref("datefmt:fmt", "dddd, MMMM Do YYYY [at] h:mm A");
  const [d, setD] = useState<Date | null>(null);
  useEffect(() => setD(new Date()), []);
  const toks = useMemo(() => tokenize(fmt), [fmt]);
  if (!d) return null;
  const lang = (col: 3 | 4 | 5 | 6, q: (s: string) => string) => toks.map((x) => ("t" in x ? x.t[col] || `{${x.t[0]}?}` : q(x.lit))).join("");
  const out = toks.map((x) => ("t" in x ? x.t[2](d) : x.lit)).join("");
  const strf = lang(3, (s) => s.replace(/%/g, "%%"));
  const java = lang(4, (s) => (/[A-Za-z]/.test(s) ? `'${s.replace(/'/g, "''")}'` : s));
  const net = lang(5, (s) => (/[A-Za-z]/.test(s) ? `'${s}'` : s));
  const go = lang(6, (s) => s);
  const intl = (() => { try { return new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "long" }).format(d); } catch { return ""; } })();
  const rows: [string, string, string][] = [
    ["dayjs / moment / date-fns-ish", fmt, `dayjs().format("${fmt}")`],
    ["Python strftime / C / PHP date()", strf, `datetime.now().strftime("${strf}")`],
    ["Java DateTimeFormatter / Kotlin", java, `DateTimeFormatter.ofPattern("${java}")`],
    [".NET ToString()", net, `DateTime.Now.ToString("${net}")`],
    ["Go time.Format", go, `time.Now().Format("${go}")`],
  ];
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
        <TextInput value={fmt} onChange={(e) => setFmt(e.target.value)} className="w-full font-mono !text-base" />
        <div className="mt-3 flex flex-wrap gap-1.5">{PRESETS.map((p) => <button key={p} onClick={() => setFmt(p)} className="rounded-md border border-border px-2 py-0.5 font-mono text-[11.5px] text-muted hover:border-accent hover:text-accent">{p}</button>)}</div>
        <div className="mt-4 flex items-center gap-3 text-2xl font-semibold">{out}<CopyButton text={out} label="" /></div>
        <p className="mt-1 text-[12px] text-faint">Intl full style in your locale: {intl}</p>
      </div>
      <Pane title="Same pattern in other languages">
        <table className="w-full text-[13px]"><tbody>{rows.map(([k, pat, code]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-56 px-3.5 py-2 text-muted">{k}</td><td className="px-3 py-2 font-mono">{pat}</td><td className="px-3 py-2 font-mono text-[11.5px] text-faint">{code}</td><td className="pr-3"><CopyButton text={pat} label="" /></td></tr>)}</tbody></table>
        <p className="px-3.5 pb-3 text-[11.5px] text-faint">{"{X?}"} means that language has no direct equivalent token. Go uses the reference date Mon Jan 2 15:04:05 MST 2006.</p>
      </Pane>
      <Pane title="Tokens (click to append)">
        <div className="grid gap-px sm:grid-cols-2 lg:grid-cols-3">{TOKENS.map((t) => <button key={t[0]} onClick={() => setFmt(fmt + t[0])} className="flex items-center gap-3 px-3.5 py-1.5 text-left text-[12.5px] hover:bg-surface-2"><code className="w-12 font-mono font-semibold text-accent">{t[0]}</code><span className="flex-1 text-muted">{t[1]}</span><span className="font-mono text-faint">{t[2](d)}</span></button>)}<div className="px-3.5 py-1.5 text-[12.5px] text-muted"><code className="font-mono text-accent">[text]</code> literal text</div></div>
      </Pane>
    </div>
  );
}
