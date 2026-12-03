"use client";

import { useMemo, useState } from "react";
import Decimal from "decimal.js";
import { usePref } from "@/lib/storage";
import { CopyButton, NumberInput, Pane, Status, TextArea } from "@/components/ui/kit";

/* A small recursive-descent evaluator over decimal.js: + - * / % ^ ! ( ), functions and constants. */
type D = Decimal;
const FUNCS: Record<string, (...a: D[]) => D> = {
  sqrt: (a) => a.sqrt(), cbrt: (a) => a.cbrt(), abs: (a) => a.abs(), ln: (a) => a.ln(), log: (a, b) => (b ? a.log(b) : a.log(10)), log2: (a) => a.log(2), exp: (a) => a.exp(),
  sin: (a) => a.sin(), cos: (a) => a.cos(), tan: (a) => a.tan(), asin: (a) => a.asin(), acos: (a) => a.acos(), atan: (a) => a.atan(),
  floor: (a) => a.floor(), ceil: (a) => a.ceil(), round: (a, b) => (b ? a.toDecimalPlaces(b.toNumber()) : a.round()), trunc: (a) => a.trunc(),
  min: (...a) => Decimal.min(...a), max: (...a) => Decimal.max(...a), pow: (a, b) => a.pow(b), mod: (a, b) => a.mod(b),
  gcd: (a, b) => { let x = a.abs().trunc(), y = b.abs().trunc(); while (!y.isZero()) [x, y] = [y, x.mod(y)]; return x; },
  lcm: (a, b) => a.mul(b).abs().div(FUNCS.gcd(a, b)),
  fact: (a) => fact(a), nCr: (n, r) => fact(n).div(fact(r).mul(fact(n.sub(r)))), nPr: (n, r) => fact(n).div(fact(n.sub(r))),
};
function fact(a: D): D {
  if (!a.isInteger() || a.isNeg()) throw new Error("factorial needs a non-negative integer");
  if (a.gt(20000)) throw new Error("factorial argument too large");
  let r = new Decimal(1);
  for (let i = 2; a.gte(i); i++) r = r.mul(i);
  return r;
}

function evaluate(src: string, vars: Record<string, D>): D {
  const toks = src.match(/\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|0x[0-9a-f]+|[A-Za-z_]\w*|\*\*|[-+*/%^!(),]/gi) ?? [];
  if (toks.join("").replace(/\s/g, "") !== src.replace(/\s/g, "").replace(/_/g, "")) {
    const bad = src.replace(/\s/g, "").split("").find((c) => !/[\w.+\-*/%^!(),]/.test(c));
    if (bad) throw new Error(`Unexpected “${bad}”`);
  }
  let i = 0;
  const peek = () => toks[i], next = () => toks[i++];
  const expect = (t: string) => { if (next() !== t) throw new Error(`Expected “${t}”`); };
  const expr = (): D => { let v = term(); while (peek() === "+" || peek() === "-") v = next() === "+" ? v.add(term()) : v.sub(term()); return v; };
  const term = (): D => { let v = unary(); while (peek() === "*" || peek() === "/" || peek() === "%") { const o = next(); const r = unary(); if (o !== "*" && r.isZero()) throw new Error("Division by zero"); v = o === "*" ? v.mul(r) : o === "/" ? v.div(r) : v.mod(r); } return v; };
  const unary = (): D => (peek() === "-" ? (next(), unary().neg()) : peek() === "+" ? (next(), unary()) : power());
  const power = (): D => { const b = postfix(); if (peek() === "^" || peek() === "**") { next(); return b.pow(unary()); } return b; };
  const postfix = (): D => { let v = atom(); while (peek() === "!") { next(); v = fact(v); } return v; };
  const atom = (): D => {
    const t = next();
    if (t === undefined) throw new Error("Unexpected end of expression");
    if (t === "(") { const v = expr(); expect(")"); return v; }
    if (/^0x/i.test(t)) return new Decimal(BigInt(t).toString());
    if (/^[\d.]/.test(t)) return new Decimal(t);
    const name = t.toLowerCase();
    if (peek() === "(") {
      next();
      const f = FUNCS[name] ?? FUNCS[t];
      if (!f) throw new Error(`Unknown function ${t}()`);
      const args: D[] = [];
      if (peek() !== ")") { args.push(expr()); while (peek() === ",") { next(); args.push(expr()); } }
      expect(")");
      return f(...args);
    }
    if (name === "pi") return Decimal.acos(-1);
    if (name === "e") return new Decimal(1).exp();
    if (name === "phi") return new Decimal(5).sqrt().add(1).div(2);
    if (t in vars) return vars[t];
    throw new Error(`Unknown name “${t}”`);
  };
  const v = expr();
  if (i < toks.length) throw new Error(`Unexpected “${toks[i]}”`);
  return v;
}

const SAMPLE = `# One expression per line; "name = expr" defines a variable
a = 2^256 - 1
a
0.1 + 0.2
fact(50)
sqrt(2)
b = 123456789012345678901234567890
b * b / 7
pi
nCr(100, 50)
ans * 2`;

export default function BigNum() {
  const [text, setText] = usePref("bignum:text", SAMPLE);
  const [prec, setPrec] = useState(60);
  const [sci, setSci] = useState(false);
  const results = useMemo(() => {
    const vars: Record<string, Decimal> = {};
    const out: { line: string; value?: string; err?: string; name?: string }[] = [];
    Decimal.set({ precision: prec, toExpPos: sci ? 21 : 9e15, toExpNeg: sci ? -7 : -9e15 });
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#") || line.startsWith("//")) { out.push({ line: raw }); continue; }
      const asg = /^([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/.exec(line);
      try {
        const v = evaluate(asg ? asg[2] : line, vars);
        vars.ans = v;
        if (asg) vars[asg[1]] = v;
        out.push({ line: raw, value: v.toString(), name: asg?.[1] });
      } catch (e) {
        out.push({ line: raw, err: (e as Error).message });
      }
    }
    return out;
  }, [text, prec, sci]);
  const last = [...results].reverse().find((r) => r.value)?.value ?? "";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <NumberInput label="Significant digits" value={prec} onChange={(v) => setPrec(Math.min(5000, Math.max(5, v)))} min={5} max={5000} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sci} onChange={(e) => setSci(e.target.checked)} /> Scientific notation</label>
        <span className="text-[12px] text-faint">Exact decimal arithmetic: 0.1 + 0.2 = 0.3. Functions: sqrt, cbrt, ln, log, log2, exp, sin…, floor, ceil, round(x, dp), gcd, lcm, fact / n!, nCr, nPr, min, max · constants pi, e, phi · ans</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Expressions"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={20} spellCheck={false} /></Pane>
        <Pane title="Results" actions={<CopyButton text={last} label="Copy last" />}>
          <div className="divide-y divide-border font-mono text-[12.5px]">
            {results.map((r, i) => (
              <div key={i} className="min-h-[22px] px-3.5 py-1">
                {r.value !== undefined ? <div className="flex items-start gap-2"><span className="text-faint">{r.name ? `${r.name} =` : "="}</span><span className="flex-1 break-all">{r.value}</span>{r.value.replace(/[-.]/g, "").length > 15 && <span className="shrink-0 text-[10.5px] text-faint">{r.value.replace(/^-|\..*$/g, "").length} digits</span>}</div>
                  : r.err ? <Status kind="error">{r.err}</Status> : <span className="text-faint">{r.line.trim()}</span>}
              </div>
            ))}
          </div>
        </Pane>
      </div>
    </div>
  );
}
