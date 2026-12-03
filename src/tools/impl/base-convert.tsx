"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { CopyButton, NumberInput, Pane, Status, TextInput, Toggle } from "@/components/ui/kit";

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const NAMES: Record<number, string> = { 2: "Binary", 8: "Octal", 10: "Decimal", 16: "Hexadecimal", 32: "Base 32", 36: "Base 36" };
const PREFIX: Record<number, string> = { 2: "0b", 8: "0o", 16: "0x" };

/** Arbitrary-precision parse of an integer string in base `b` (handles prefixes, _ and spaces). */
export function parseBig(s: string, b: number): bigint {
  let t = s.trim().toLowerCase().replace(/[_\s,]/g, "");
  let neg = false;
  if (t.startsWith("-")) { neg = true; t = t.slice(1); }
  if (b === 16) t = t.replace(/^0x/, "");
  if (b === 2) t = t.replace(/^0b/, "");
  if (b === 8) t = t.replace(/^0o/, "");
  if (!t) throw new Error("Empty number");
  let v = 0n;
  const B = BigInt(b);
  for (const c of t) {
    const d = DIGITS.indexOf(c);
    if (d < 0 || d >= b) throw new Error(`“${c}” isn't a valid base-${b} digit`);
    v = v * B + BigInt(d);
  }
  return neg ? -v : v;
}
const group = (s: string, n: number, sep = " ") => s.replace(new RegExp(`\\B(?=(.{${n}})+$)`, "g"), sep);

export default function BaseConvert({ preset }: ToolProps) {
  const [from, setFrom] = useState<number>(Number(preset?.from ?? 10));
  const [input, setInput] = useState(from === 2 ? "101010" : from === 16 ? "ff" : "255");
  const [custom, setCustom] = useState(preset?.to ? Number(preset.to) : 36);
  const [grouped, setGrouped] = useState(true);
  const [bits, setBits] = useState(32);
  const res = useMemo(() => { try { return { v: parseBig(input, from), err: "" }; } catch (e) { return { v: null, err: (e as Error).message }; } }, [input, from]);
  const highlight = preset?.to ? Number(preset.to) : undefined;
  const bases = [...new Set([2, 8, 10, 16, ...(highlight ? [highlight] : []), custom])];
  const v = res.v;
  const twos = v !== null && v < 0n ? ((1n << BigInt(bits)) + v).toString(2).padStart(bits, "1") : v?.toString(2).padStart(bits, "0") ?? "";
  const fits = v !== null && v >= -(1n << BigInt(bits - 1)) && v < 1n << BigInt(bits);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <TextInput value={input} onChange={(e) => setInput(e.target.value)} className="min-w-72 flex-1 font-mono !text-lg" placeholder="Number…" autoFocus />
        <div className="flex flex-wrap gap-1">{[2, 8, 10, 16].map((b) => <button key={b} onClick={() => { if (v !== null) setInput(v.toString(b)); setFrom(b); }} className={clsx("rounded-lg border px-3 py-1.5 text-sm", from === b ? "border-accent bg-accent text-white" : "border-border hover:border-accent")}>{NAMES[b]}</button>)}</div>
        <NumberInput label="Input base" value={from} onChange={(b) => setFrom(Math.min(36, Math.max(2, b)))} min={2} max={36} />
      </div>
      {res.err && input.trim() && <Status kind="error">{res.err}</Status>}
      {v !== null && (
        <>
          <div className="flex flex-wrap items-center gap-3"><Toggle checked={grouped} onChange={setGrouped} label="Group digits" /><NumberInput label="Any base (2–36)" value={custom} onChange={(b) => setCustom(Math.min(36, Math.max(2, b)))} min={2} max={36} /></div>
          <div className="space-y-2">
            {bases.map((b) => {
              const raw = v.toString(b);
              const neg = raw.startsWith("-");
              const body = neg ? raw.slice(1) : raw;
              const shown = (neg ? "-" : "") + (grouped ? group(b === 10 ? body : body.toUpperCase(), b === 2 ? 4 : b === 16 ? 2 : 3, b === 10 ? "," : " ") : b === 16 ? body.toUpperCase() : body);
              return (
                <div key={b} className={clsx("flex items-center gap-3 rounded-xl border bg-surface p-3 shadow-card", b === highlight ? "border-accent" : "border-border")}>
                  <div className="w-36 shrink-0"><div className="text-sm font-semibold">{NAMES[b] ?? `Base ${b}`}</div><div className="text-[11px] text-faint">base {b}{PREFIX[b] ? ` · ${PREFIX[b]}` : ""} · {body.length} digits</div></div>
                  <div className="min-w-0 flex-1 font-mono text-[15px] break-all">{shown}</div>
                  <CopyButton text={(neg ? "-" : "") + (PREFIX[b] ?? "") + body} label="" />
                </div>
              );
            })}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Pane title={`Two's complement (${bits}-bit)`} actions={<div className="flex gap-1">{[8, 16, 32, 64].map((n) => <button key={n} onClick={() => setBits(n)} className={clsx("rounded px-1.5 text-[11px]", bits === n ? "bg-accent text-white" : "text-muted")}>{n}</button>)}</div>}>
              <div className="space-y-1 p-3.5 font-mono text-[13px]">
                {!fits && <p className="text-bad">Doesn&apos;t fit in a signed {bits}-bit integer.</p>}
                <p className="break-all">{group(twos.slice(-bits), 4)}</p>
                <p className="text-muted">hex 0x{BigInt("0b" + (twos.slice(-bits) || "0")).toString(16).toUpperCase().padStart(bits / 4, "0")} · unsigned {BigInt("0b" + (twos.slice(-bits) || "0")).toString()}</p>
              </div>
            </Pane>
            <Pane title="Facts">
              <ul className="space-y-1 p-3.5 text-[13px] text-muted">
                <li>Bit length: <b className="text-fg">{v === 0n ? 1 : (v < 0n ? -v : v).toString(2).length}</b></li>
                <li>Set bits (popcount): <b className="text-fg">{(v < 0n ? -v : v).toString(2).replace(/0/g, "").length}</b></li>
                <li>Even/odd: <b className="text-fg">{v % 2n === 0n ? "even" : "odd"}</b> · Power of two: <b className="text-fg">{v > 0n && (v & (v - 1n)) === 0n ? "yes" : "no"}</b></li>
                {v >= 32n && v < 0x110000n && <li>As a character: <b className="text-fg">{String.fromCodePoint(Number(v))}</b> (U+{v.toString(16).toUpperCase().padStart(4, "0")})</li>}
                {v >= 0n && v < 1n << 53n && <li>As bytes: <b className="font-mono text-fg">{group(v.toString(16).padStart(Math.ceil(v.toString(16).length / 2) * 2, "0").toUpperCase(), 2)}</b></li>}
              </ul>
            </Pane>
          </div>
        </>
      )}
    </div>
  );
}
