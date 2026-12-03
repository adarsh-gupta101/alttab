"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Pane, Segmented, Status, TextInput } from "@/components/ui/kit";
import { CopyButton } from "@/components/ui/kit";

type Prec = "64" | "32" | "16";
const CFG = { "64": { e: 11, m: 52, bias: 1023 }, "32": { e: 8, m: 23, bias: 127 }, "16": { e: 5, m: 10, bias: 15 } } as const;

function toF16Bits(x: number) {
  const f = new Float32Array([x]);
  const u = new Uint32Array(f.buffer)[0];
  const sign = (u >>> 16) & 0x8000;
  const e = ((u >>> 23) & 0xff) - 127 + 15;
  let m = u & 0x7fffff;
  if (((u >>> 23) & 0xff) === 0xff) return sign | 0x7c00 | (m ? 0x200 : 0);
  if (e >= 0x1f) return sign | 0x7c00;
  if (e <= 0) { if (e < -10) return sign; m = (m | 0x800000) >> (1 - e); return sign | ((m + 0x1000) >> 13); }
  const r = sign | (e << 10) | ((m + 0x1000) >> 13);
  return r;
}
function fromF16Bits(h: number) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, m = h & 0x3ff;
  if (e === 0) return s * 2 ** -14 * (m / 1024);
  if (e === 0x1f) return m ? NaN : s * Infinity;
  return s * 2 ** (e - 15) * (1 + m / 1024);
}

function bitsOf(x: number, p: Prec): string {
  if (p === "64") { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, x); return b.getBigUint64(0).toString(2).padStart(64, "0"); }
  if (p === "32") { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, x); return b.getUint32(0).toString(2).padStart(32, "0"); }
  return toF16Bits(x).toString(2).padStart(16, "0");
}
function valueOf(bits: string, p: Prec): number {
  if (p === "64") { const b = new DataView(new ArrayBuffer(8)); b.setBigUint64(0, BigInt("0b" + bits)); return b.getFloat64(0); }
  if (p === "32") { const b = new DataView(new ArrayBuffer(4)); b.setUint32(0, parseInt(bits, 2)); return b.getFloat32(0); }
  return fromF16Bits(parseInt(bits, 2));
}

/** Exact decimal expansion of a binary float (every double has a finite one). */
function exact(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const b = new DataView(new ArrayBuffer(8));
  b.setFloat64(0, x);
  const u = b.getBigUint64(0);
  const e = Number((u >> 52n) & 0x7ffn);
  let m = u & ((1n << 52n) - 1n);
  let exp = e - 1075;
  if (e) m |= 1n << 52n; else exp = -1074;
  let s: string;
  if (exp >= 0) s = (m << BigInt(exp)).toString();
  else {
    const digits = (m * 5n ** BigInt(-exp)).toString().padStart(-exp + 1, "0");
    s = `${digits.slice(0, digits.length + exp)}.${digits.slice(digits.length + exp)}`.replace(/0+$/, "").replace(/\.$/, "");
  }
  return (x < 0 ? "-" : "") + s;
}

export default function Float() {
  const [p, setP] = useState<Prec>("64");
  const [input, setInput] = useState("0.1");
  const [bits, setBits] = useState<string | null>(null);
  const cfg = CFG[p];
  const x = useMemo(() => { const t = input.trim().toLowerCase(); return t === "nan" ? NaN : t === "inf" || t === "infinity" ? Infinity : t === "-inf" || t === "-infinity" ? -Infinity : Number(t); }, [input]);
  const b = bits ?? (Number.isNaN(x) && input.trim().toLowerCase() !== "nan" ? null : bitsOf(x, p));
  if (!b) return <div className="space-y-3"><TextInput value={input} onChange={(e) => setInput(e.target.value)} className="w-full font-mono !text-lg" /><Status kind="error">Not a number.</Status></div>;
  const stored = valueOf(b, p);
  const sign = b[0], expB = b.slice(1, 1 + cfg.e), manB = b.slice(1 + cfg.e);
  const expV = parseInt(expB, 2);
  const kind = expV === 0 ? (/1/.test(manB) ? "Subnormal" : "Zero") : expV === (1 << cfg.e) - 1 ? (/1/.test(manB) ? "NaN" : "Infinity") : "Normal";
  const flip = (i: number) => setBits(b.slice(0, i) + (b[i] === "1" ? "0" : "1") + b.slice(i + 1));
  const hex = BigInt("0b" + b).toString(16).toUpperCase().padStart(b.length / 4, "0");
  const err = Number.isFinite(x) && Number.isFinite(stored) && bits === null ? stored - x : 0;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <TextInput value={bits === null ? input : String(stored)} onChange={(e) => { setInput(e.target.value); setBits(null); }} className="min-w-64 flex-1 font-mono !text-lg" />
        <Segmented value={p} onChange={(v) => { setP(v); setBits(null); }} options={[["64", "double (64)"], ["32", "float (32)"], ["16", "half (16)"]]} />
        <div className="flex flex-wrap gap-1">{["0.1", "0.1+0.2", "1/3", "-2.5", "65504", "1e-40", "NaN", "Infinity"].map((v) => <button key={v} onClick={() => { setInput(v === "0.1+0.2" ? String(0.1 + 0.2) : v === "1/3" ? String(1 / 3) : v); setBits(null); }} className="rounded-md border border-border px-2 py-0.5 font-mono text-[11px] text-muted hover:border-accent">{v}</button>)}</div>
      </div>
      <Pane title="Bits: click any bit to flip it">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-0.5 font-mono text-[12px]">
            {b.split("").map((c, i) => {
              const part = i === 0 ? "s" : i <= cfg.e ? "e" : "m";
              return <button key={i} onClick={() => flip(i)} title={part === "s" ? "sign" : part === "e" ? `exponent bit ${cfg.e - i}` : `mantissa bit ${b.length - 1 - i}`} className={clsx("h-7 w-[18px] rounded-sm font-semibold transition hover:scale-110", part === "s" ? (c === "1" ? "bg-rose-500 text-white" : "bg-rose-500/15 text-rose-500") : part === "e" ? (c === "1" ? "bg-emerald-500 text-white" : "bg-emerald-500/15 text-emerald-600") : c === "1" ? "bg-accent text-white" : "bg-accent/10 text-accent", (i === 0 || i === cfg.e) && "mr-2")}>{c}</button>;
            })}
          </div>
          <div className="grid gap-3 text-[13px] sm:grid-cols-3">
            <div className="rounded-lg bg-rose-500/10 p-2.5"><div className="text-[11px] text-rose-500">Sign</div><div className="font-mono">{sign} → {sign === "1" ? "−" : "+"}</div></div>
            <div className="rounded-lg bg-emerald-500/10 p-2.5"><div className="text-[11px] text-emerald-600">Exponent ({cfg.e} bits, bias {cfg.bias})</div><div className="font-mono">{expV} − {cfg.bias} = {kind === "Subnormal" || kind === "Zero" ? 1 - cfg.bias : expV - cfg.bias}</div></div>
            <div className="rounded-lg bg-accent/10 p-2.5"><div className="text-[11px] text-accent">Mantissa ({cfg.m} bits)</div><div className="font-mono">{kind === "Subnormal" || kind === "Zero" ? "0." : "1."}{manB.replace(/0+$/, "") || "0"}₂</div></div>
          </div>
        </div>
      </Pane>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Stored value">
          <table className="w-full text-[13px]"><tbody>
            {[["Type", kind], ["Value", String(stored)], ["Exact decimal", exact(stored)], ["Hex bits", `0x${hex}`], ["Error vs input", err ? err.toExponential(4) : "exactly representable"]].map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-36 px-3.5 py-2 align-top text-muted">{k}</td><td className="px-3 py-2 font-mono break-all">{v}</td><td className="w-10 pr-2"><CopyButton text={v} label="" /></td></tr>)}
          </tbody></table>
        </Pane>
        <Pane title={`${p}-bit limits`}>
          <table className="w-full text-[13px]"><tbody>
            {(p === "64" ? [["Max", "1.7976931348623157e308"], ["Min normal", "2.2250738585072014e-308"], ["Min subnormal", "5e-324"], ["Epsilon", "2.220446049250313e-16"], ["Safe integers", "±9007199254740991"], ["Decimal digits", "15–17"]] : p === "32" ? [["Max", "3.4028235e38"], ["Min normal", "1.1754944e-38"], ["Min subnormal", "1.4e-45"], ["Epsilon", "1.1920929e-7"], ["Exact integers", "±16777216"], ["Decimal digits", "6–9"]] : [["Max", "65504"], ["Min normal", "6.104e-5"], ["Min subnormal", "5.96e-8"], ["Epsilon", "0.000977"], ["Exact integers", "±2048"], ["Decimal digits", "3–4"]]).map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-36 px-3.5 py-2 text-muted">{k}</td><td className="px-3 py-2 font-mono">{v}</td></tr>)}
          </tbody></table>
        </Pane>
      </div>
    </div>
  );
}
