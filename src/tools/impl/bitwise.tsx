"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Pane, Segmented, Status, TextInput, Toggle } from "@/components/ui/kit";
import { CopyButton } from "@/components/ui/kit";

/** Parses 0x.., 0b.., 0o.., or decimal into a BigInt. */
function num(s: string): bigint {
  const t = s.trim().replace(/_/g, "");
  if (/^-?0[xX][0-9a-fA-F]+$/.test(t) || /^-?0[bB][01]+$/.test(t) || /^-?0[oO][0-7]+$/.test(t) || /^-?\d+$/.test(t)) return t.startsWith("-") ? -BigInt(t.slice(1)) : BigInt(t);
  throw new Error(`Not an integer: ${s}`);
}

const OPS: [string, string, (a: bigint, b: bigint, w: bigint) => bigint][] = [
  ["AND", "a & b", (a, b) => a & b],
  ["OR", "a | b", (a, b) => a | b],
  ["XOR", "a ^ b", (a, b) => a ^ b],
  ["NAND", "~(a & b)", (a, b) => ~(a & b)],
  ["NOR", "~(a | b)", (a, b) => ~(a | b)],
  ["NOT a", "~a", (a) => ~a],
  ["a << b", "shift left", (a, b) => a << b],
  ["a >> b", "arithmetic shift right", (a, b) => a >> b],
  ["a >>> b", "logical shift right", (a, b, w) => (a & ((1n << w) - 1n)) >> b],
  ["ROL", "rotate left by b", (a, b, w) => { const m = (1n << w) - 1n, x = a & m, s = b % w; return ((x << s) | (x >> (w - s))) & m; }],
  ["ROR", "rotate right by b", (a, b, w) => { const m = (1n << w) - 1n, x = a & m, s = b % w; return ((x >> s) | (x << (w - s))) & m; }],
  ["a & ~b", "clear bits of b", (a, b) => a & ~b],
];

export default function Bitwise() {
  const [a, setA] = useState("0b1011_0110");
  const [b, setB] = useState("0x0F");
  const [width, setWidth] = useState<"8" | "16" | "32" | "64">("32");
  const [signed, setSigned] = useState(true);
  const [aBits, setABits] = useState<bigint | null>(null);
  const W = BigInt(width);
  const mask = (1n << W) - 1n;
  const parsed = useMemo(() => { try { return { a: num(a), b: num(b), err: "" }; } catch (e) { return { a: 0n, b: 0n, err: (e as Error).message }; } }, [a, b]);
  const wrap = (v: bigint) => { const u = v & mask; return signed && u >> (W - 1n) ? u - (1n << W) : u; };
  const bin = (v: bigint) => (v & mask).toString(2).padStart(Number(W), "0");
  const A = aBits ?? parsed.a;
  const Bits = ({ v, onFlip }: { v: bigint; onFlip?: (i: number) => void }) => (
    <div className="flex flex-wrap gap-y-1 font-mono text-[12px]">
      {bin(v).split("").map((c, i) => <button key={i} disabled={!onFlip} onClick={() => onFlip?.(Number(W) - 1 - i)} title={`bit ${Number(W) - 1 - i}`} className={clsx("h-6 w-5 rounded-sm", c === "1" ? "bg-accent text-white" : "bg-surface-3 text-faint", i % 4 === 3 && "mr-1.5", onFlip && "hover:ring-2 hover:ring-accent/40")}>{c}</button>)}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-3 shadow-card">
        <label className="text-[12px] text-muted">a<TextInput value={a} onChange={(e) => { setA(e.target.value); setABits(null); }} className="mt-1 block w-48 font-mono" /></label>
        <label className="text-[12px] text-muted">b<TextInput value={b} onChange={(e) => setB(e.target.value)} className="mt-1 block w-48 font-mono" /></label>
        <Segmented value={width} onChange={setWidth} size="sm" options={[["8", "8-bit"], ["16", "16-bit"], ["32", "32-bit"], ["64", "64-bit"]]} />
        <Toggle checked={signed} onChange={setSigned} label="Signed" />
        <span className="text-[11.5px] text-faint">Accepts 0x, 0b, 0o or decimal</span>
      </div>
      {parsed.err ? <Status kind="error">{parsed.err}</Status> : (
        <>
          <Pane title="a: click bits to toggle">
            <div className="space-y-2 p-3.5"><Bits v={A} onFlip={(i) => setABits((A & mask) ^ (1n << BigInt(i)))} /><p className="font-mono text-[12px] text-muted">dec {wrap(A).toString()} · hex 0x{(A & mask).toString(16).toUpperCase()} {aBits !== null && <button className="ml-2 text-accent" onClick={() => { setA("0x" + (A & mask).toString(16)); setABits(null); }}>use as input</button>}</p></div>
          </Pane>
          <Pane title="b"><div className="space-y-2 p-3.5"><Bits v={parsed.b} /><p className="font-mono text-[12px] text-muted">dec {wrap(parsed.b).toString()} · hex 0x{(parsed.b & mask).toString(16).toUpperCase()}</p></div></Pane>
          <div className="space-y-2">
            {OPS.map(([name, desc, f]) => {
              let r: bigint;
              try { r = f(A, parsed.b, W); } catch { return null; }
              if ((name.includes("<<") || name.includes(">>")) && (parsed.b < 0n || parsed.b > 1024n)) return null;
              const hex = "0x" + (r & mask).toString(16).toUpperCase();
              return (
                <div key={name} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-2.5 shadow-card">
                  <div className="w-28"><div className="font-mono text-sm font-semibold">{name}</div><div className="text-[10.5px] text-faint">{desc}</div></div>
                  <div className="flex-1"><Bits v={r} /></div>
                  <div className="w-44 text-right font-mono text-[12px]"><div>{wrap(r).toString()}</div><div className="text-muted">{hex}</div></div>
                  <CopyButton text={hex} label="" />
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
