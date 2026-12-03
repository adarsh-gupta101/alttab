"use client";

import { useEffect, useMemo, useState } from "react";
import type { ToolProps } from "..";
import { CopyButton, NumberInput, Pane, Segmented, TextArea, TextInput, Toggle } from "@/components/ui/kit";
import { Stat } from "@/components/ui/Charts";

type Mode = "diff" | "add" | "business" | "week";
const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(s + "T00:00:00Z");

/** ISO-8601 week number and week-year. */
export function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { week: Math.ceil(((t.getTime() - y0.getTime()) / DAY + 1) / 7), year: t.getUTCFullYear() };
}
function diffYMD(a: Date, b: Date) {
  const [s, e] = a <= b ? [a, b] : [b, a];
  let y = e.getUTCFullYear() - s.getUTCFullYear();
  let m = e.getUTCMonth() - s.getUTCMonth();
  let d = e.getUTCDate() - s.getUTCDate();
  if (d < 0) { m--; d += new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth(), 0)).getUTCDate(); }
  if (m < 0) { y--; m += 12; }
  return { y, m, d };
}

export default function DateCalc({ preset }: ToolProps) {
  const [mode, setMode] = useState<Mode>((preset?.mode as Mode) ?? "diff");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [n, setN] = useState(30);
  const [unit, setUnit] = useState<"days" | "weeks" | "months" | "years" | "bdays">("days");
  const [inclusive, setInclusive] = useState(false);
  const [weekend, setWeekend] = useState("0,6");
  const [holidays, setHolidays] = useState("");
  useEffect(() => { const t = new Date(); setA(iso(t)); setB(iso(new Date(t.getTime() + 90 * DAY))); }, []);

  const hol = useMemo(() => new Set(holidays.split(/[\s,]+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x))), [holidays]);
  const we = useMemo(() => new Set(weekend.split(",").map(Number)), [weekend]);
  const isBiz = (d: Date) => !we.has(d.getUTCDay()) && !hol.has(iso(d));

  if (!a) return null;
  const A = parse(a), B = parse(b);
  const valid = !Number.isNaN(A.getTime()) && !Number.isNaN(B.getTime());
  const days = valid ? Math.round((B.getTime() - A.getTime()) / DAY) + (inclusive ? Math.sign(B.getTime() - A.getTime() || 1) : 0) : 0;
  let biz = 0, wkend = 0, holi = 0;
  if (valid) {
    const [s, e] = A <= B ? [A, B] : [B, A];
    for (let t = s.getTime(); t < e.getTime() + (inclusive ? DAY : 0); t += DAY) { const d = new Date(t); if (we.has(d.getUTCDay())) wkend++; else if (hol.has(iso(d))) holi++; else biz++; }
  }
  const ymd = valid ? diffYMD(A, B) : { y: 0, m: 0, d: 0 };

  let added = A;
  if (valid) {
    if (unit === "bdays") { let left = Math.abs(n); const dir = Math.sign(n) || 1; let t = A.getTime(); while (left > 0) { t += dir * DAY; if (isBiz(new Date(t))) left--; } added = new Date(t); }
    else { const d = new Date(A); if (unit === "days") d.setUTCDate(d.getUTCDate() + n); if (unit === "weeks") d.setUTCDate(d.getUTCDate() + 7 * n); if (unit === "months") d.setUTCMonth(d.getUTCMonth() + n); if (unit === "years") d.setUTCFullYear(d.getUTCFullYear() + n); added = d; }
  }
  const wk = isoWeek(A);
  const dayOfYear = Math.floor((A.getTime() - Date.UTC(A.getUTCFullYear(), 0, 1)) / DAY) + 1;
  const weekStart = new Date(A.getTime() - ((A.getUTCDay() || 7) - 1) * DAY);
  const long = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

  return (
    <div className="space-y-4">
      <Segmented value={mode} onChange={setMode} options={[["diff", "Difference"], ["add", "Add / subtract"], ["business", "Business days"], ["week", "Week number"]]} />
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-3 shadow-card">
        <label className="text-[12px] text-muted">{mode === "week" ? "Date" : "Start"}<TextInput type="date" value={a} onChange={(e) => setA(e.target.value)} className="mt-1 block" /></label>
        {(mode === "diff" || mode === "business") && <label className="text-[12px] text-muted">End<TextInput type="date" value={b} onChange={(e) => setB(e.target.value)} className="mt-1 block" /></label>}
        {mode === "add" && <><NumberInput label="Amount (negative subtracts)" value={n} onChange={setN} /><Segmented value={unit} onChange={setUnit} size="sm" options={[["days", "Days"], ["bdays", "Business days"], ["weeks", "Weeks"], ["months", "Months"], ["years", "Years"]]} /></>}
        {(mode === "diff" || mode === "business") && <Toggle checked={inclusive} onChange={setInclusive} label="Include end date" />}
      </div>
      {!valid ? null : mode === "diff" ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Days" value={days.toLocaleString()} />
          <Stat label="Weeks" value={`${Math.trunc(days / 7)}w ${Math.abs(days % 7)}d`} />
          <Stat label="Years · months · days" value={`${ymd.y}y ${ymd.m}m ${ymd.d}d`} />
          <Stat label="Business days (Mon–Fri)" value={biz.toLocaleString()} />
          <Stat label="Hours" value={(days * 24).toLocaleString()} />
          <Stat label="Minutes" value={(days * 1440).toLocaleString()} />
          <Stat label="Seconds" value={(days * 86400).toLocaleString()} />
          <Stat label="Weekend days" value={wkend} />
        </div>
      ) : mode === "add" ? (
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-card"><div className="text-[12px] text-faint">Result</div><div className="mt-1 flex items-center gap-3 text-2xl font-semibold">{long(added)}<CopyButton text={iso(added)} label="" /></div><div className="mt-1 font-mono text-sm text-muted">{iso(added)} · ISO week {isoWeek(added).week} · {Math.round((added.getTime() - A.getTime()) / DAY)} calendar days</div></div>
      ) : mode === "business" ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Business days" value={biz} />
            <Stat label="Weekend days" value={wkend} />
            <Stat label="Holidays (on weekdays)" value={holi} />
            <Stat label="Calendar days" value={Math.abs(days)} />
            <Stat label="Working hours (8h)" value={biz * 8} />
            <Stat label="Working weeks" value={(biz / 5).toFixed(1)} />
          </div>
          <div className="space-y-2">
            <Segmented value={weekend} onChange={setWeekend} size="sm" options={[["0,6", "Sat–Sun weekend"], ["5,6", "Fri–Sat"], ["0", "Sun only"]]} />
            <Pane title="Holidays (YYYY-MM-DD, one per line)"><TextArea value={holidays} onChange={(e) => setHolidays(e.target.value)} rows={5} placeholder={"2026-12-25\n2027-01-01"} /></Pane>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="ISO week" value={`W${String(wk.week).padStart(2, "0")}`} sub={`${wk.year}-W${String(wk.week).padStart(2, "0")}-${A.getUTCDay() || 7}`} />
          <Stat label="Day of year" value={dayOfYear} sub={`${(new Date(Date.UTC(A.getUTCFullYear(), 11, 31)).getTime() - A.getTime()) / DAY} days left`} />
          <Stat label="Week runs" value={`${iso(weekStart).slice(5)} → ${iso(new Date(weekStart.getTime() + 6 * DAY)).slice(5)}`} sub="Monday to Sunday" />
          <Stat label="Quarter" value={`Q${Math.floor(A.getUTCMonth() / 3) + 1}`} sub={long(A)} />
          <Stat label="US week (Sun start)" value={Math.ceil((dayOfYear + new Date(Date.UTC(A.getUTCFullYear(), 0, 1)).getUTCDay()) / 7)} />
          <Stat label="Weeks in year" value={isoWeek(new Date(Date.UTC(A.getUTCFullYear(), 11, 28))).week} />
          <Stat label="Leap year" value={new Date(Date.UTC(A.getUTCFullYear(), 1, 29)).getUTCDate() === 29 ? "Yes" : "No"} />
          <Stat label="Unix (midnight UTC)" value={A.getTime() / 1000} />
        </div>
      )}
    </div>
  );
}
