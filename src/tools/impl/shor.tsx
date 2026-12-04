"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Atom, Check, Dices, PartyPopper, Play, RotateCcw, X } from "lucide-react";
import { Button, Pane, Status } from "@/components/ui/kit";
import { convergents, order } from "@/lib/numtheory";

/* An exact simulation of Shor's algorithm for small N. The quantum part (modular exponentiation in
   superposition, then a quantum Fourier transform) is reproduced by computing the measurement
   distribution analytically; the classical part (continued fractions, gcd) is done for real. */

const PRESETS = [15, 21, 33, 35, 51, 55, 77, 91, 119, 143, 187, 221, 247];
const gcdN = (a: number, b: number): number => (b ? gcdN(b, a % b) : a);
const powMod = (a: number, e: number, m: number) => {
  let r = 1, b = a % m;
  while (e > 0) {
    if (e & 1) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1;
  }
  return r;
};
const isPrime = (n: number) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const primePower = (n: number) => { for (let k = 2; 2 ** k <= n; k++) { const r = Math.round(n ** (1 / k)); for (const c of [r - 1, r, r + 1]) if (c > 1 && c ** k === n) return c; } return 0; };

function validate(N: number): string {
  if (!Number.isInteger(N) || N < 6 || N > 255) return "Pick an N from 6 to 255 (larger N needs too many simulated states).";
  if (N % 2 === 0) return `${N} is even, so 2 is a factor; Shor's algorithm is only needed for odd numbers.`;
  if (isPrime(N)) return `${N} is prime, so there is nothing to factor.`;
  const pp = primePower(N);
  if (pp) return `${N} is a power of ${pp}; that's found classically before running Shor.`;
  return "";
}

/** Probability of measuring each y after the QFT, for period r over Q states. */
function distribution(Q: number, r: number): Float64Array {
  const P = new Float64Array(Q);
  const m = Math.floor(Q / r), extra = Q % r; // `extra` residues occur m+1 times, the rest m times
  const g = (y: number, mm: number) => {
    const s = Math.sin((Math.PI * y * r) / Q);
    if (Math.abs(s) < 1e-12) return mm * mm;
    const t = Math.sin((Math.PI * y * r * mm) / Q);
    return (t * t) / (s * s);
  };
  for (let y = 0; y < Q; y++) P[y] = (extra * g(y, m + 1) + (r - extra) * g(y, m)) / (Q * Q);
  return P;
}

type Attempt = { y: number; frac: [number, number][]; r: number | null; ok: boolean; why: string; factors?: [number, number] };

export default function Shor() {
  const [N, setN] = useState(21);
  const [a, setA] = useState(2);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const err = validate(N);
  const q = err ? 0 : Math.ceil(Math.log2(N * N));
  const Q = 2 ** q;
  const g = err ? 1 : gcdN(a, N);
  const r = err || g !== 1 ? 0 : order(a, N);

  const P = useMemo(() => (r ? distribution(Q, r) : null), [Q, r]);
  const cdf = useMemo(() => { if (!P) return null; const c = new Float64Array(P.length); let s = 0; P.forEach((p, i) => (c[i] = s += p)); return c; }, [P]);

  function randomA(n = N) {
    let x = 2 + Math.floor(Math.random() * (n - 3));
    if (Math.random() < 0.85) while (gcdN(x, n) !== 1) x = 2 + Math.floor(Math.random() * (n - 3)); // usually coprime, occasionally lucky
    setA(x);
    setAttempts([]);
  }
  function pickN(n: number) {
    setN(n);
    setAttempts([]);
    if (!validate(n)) randomA(n);
  }

  function measure() {
    if (!cdf) return;
    const u = Math.random() * cdf[cdf.length - 1];
    let lo = 0, hi = cdf.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < u) lo = mid + 1; else hi = mid; }
    const y = lo;
    const frac = convergents(y, Q).filter(([, d]) => d > 0 && d < N);
    let found: number | null = null;
    for (const [, d] of frac) {
      // the convergent's denominator may be a divisor of r: try small multiples too
      for (let k = 1; k * d < N && !found; k++) if (powMod(a, k * d, N) === 1) found = k * d;
      if (found) break;
    }
    let att: Attempt;
    if (y === 0) att = { y, frac, r: null, ok: false, why: "Measured 0, which carries no information about the period. Measure again." };
    else if (!found) att = { y, frac, r: null, ok: false, why: "No convergent gave a valid period. This happens sometimes; measure again." };
    else if (found % 2) att = { y, frac, r: found, ok: false, why: `Period r = ${found} is odd, so a^(r/2) isn't an integer. Choose a different a.` };
    else {
      const h = powMod(a, found / 2, N);
      if (h === N - 1) att = { y, frac, r: found, ok: false, why: `a^(r/2) ≡ −1 (mod N), which only gives trivial factors. Choose a different a.` };
      else att = { y, frac, r: found, ok: true, why: "", factors: [gcdN(h - 1, N), gcdN(h + 1, N)] };
    }
    setAttempts((x) => [att, ...x].slice(0, 6));
  }

  const done = attempts.find((x) => x.ok);
  const fvals = r ? Array.from({ length: Math.min(Q, Math.max(24, Math.min(64, r * 4))) }, (_, x) => powMod(a, x, N)) : [];

  return (
    <div className="space-y-4">
      <Pane title="1 · Choose the number to factor">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((n) => (
              <button key={n} onClick={() => pickN(n)} className={clsx("rounded-full border px-2.5 py-0.5 text-[12.5px] tabular-nums transition", n === N ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:border-border-strong hover:text-fg")}>{n}</button>
            ))}
            <input type="number" min={6} max={255} value={N} onChange={(e) => pickN(e.target.valueAsNumber || 0)} className="h-7 w-20 rounded-full border border-border bg-surface px-3 text-[12.5px] tabular-nums outline-none focus:border-accent" aria-label="Custom N" />
          </div>
          {err ? <Status kind="info">{err}</Status> : (
            <p className="text-[13px] text-muted">
              Simulating <b className="text-fg">{q + Math.ceil(Math.log2(N))} qubits</b>: {q} in the input register (Q = 2<sup>{q}</sup> = {Q.toLocaleString()} states, so N² ≤ Q) and {Math.ceil(Math.log2(N))} to hold aˣ mod N. RSA-2048 would need about 4,100 perfect qubits.
            </p>
          )}
        </div>
      </Pane>

      {!err && (
        <Pane title="2 · Pick a random a" actions={<Button size="sm" variant="ghost" onClick={() => randomA()}><Dices className="h-3.5 w-3.5" /> New a</Button>}>
          <div className="p-4 text-[13.5px]">
            <p>a = <b className="font-mono text-[15px]">{a}</b>, gcd(a, N) = <b className="font-mono">{g}</b></p>
            {g !== 1 ? (
              <div className="mt-2 flex items-center gap-2 rounded-lg bg-ok/10 p-3 text-ok"><PartyPopper className="h-4 w-4" /> Lucky guess! gcd({a}, {N}) = {g} is already a factor: {N} = {g} × {N / g}. In practice this almost never happens.</div>
            ) : (
              <p className="mt-1 text-muted">a shares no factor with N. Now we need the <b className="text-fg">period r</b>: the smallest r with a<sup>r</sup> ≡ 1 (mod N). Finding r is hard classically and easy for a quantum computer.</p>
            )}
          </div>
        </Pane>
      )}

      {!err && r > 0 && P && (
        <>
          <Pane title={<span className="flex items-center gap-1.5"><Atom className="h-3.5 w-3.5" /> 3 · Quantum part: compute aˣ mod N for every x at once</span>}>
            <div className="p-4">
              <p className="mb-3 text-[13px] text-muted">The register holds every x from 0 to {Q - 1} in superposition, and one circuit computes f(x) = {a}ˣ mod {N} for all of them. The values repeat, and that hidden period is what we want (the simulator knows it is r = {r}; the quantum computer doesn&apos;t).</p>
              <Bars values={fvals} max={N} highlightEvery={r} height={110} label={(x, v) => `x=${x}: ${a}^${x} mod ${N} = ${v}`} />
            </div>
          </Pane>

          <Pane title="4 · Quantum Fourier transform, then measure">
            <div className="p-4">
              <p className="mb-3 text-[13px] text-muted">The QFT turns the period into sharp peaks near multiples of Q/r = {(Q / r).toFixed(1)}. Measuring collapses the register to one of them at random, with these probabilities:</p>
              <Spectrum P={P} r={r} marks={attempts.map((x) => x.y)} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="primary" onClick={measure}><Play className="h-4 w-4" /> {attempts.length ? "Measure again" : "Measure"}</Button>
                {attempts.length > 0 && <Button variant="ghost" onClick={() => setAttempts([])}><RotateCcw className="h-3.5 w-3.5" /> Reset</Button>}
              </div>
            </div>
          </Pane>

          {attempts.length > 0 && (
            <Pane title="5 · Classical part: continued fractions and gcd">
              <ul className="divide-y divide-border">
                {attempts.map((t, i) => (
                  <li key={attempts.length - i} className="px-4 py-3 text-[13px]" style={{ animation: i === 0 ? "alt-pop .35s ease-out" : undefined }}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {t.ok ? <Check className="h-4 w-4 text-ok" /> : <X className="h-4 w-4 text-warn" />}
                      <span>Measured y = <b className="font-mono">{t.y}</b>, so y/Q = {t.y}/{Q} ≈ {(t.y / Q).toFixed(5)}</span>
                      {t.frac.length > 0 && <span className="text-muted">convergents: {t.frac.slice(0, 6).map(([n, d]) => `${n}/${d}`).join(", ")}</span>}
                    </div>
                    {t.ok && t.factors ? (
                      <div className="mt-2 rounded-lg bg-ok/10 p-3">
                        <p className="text-ok">Period <b>r = {t.r}</b>. Then {a}<sup>{t.r! / 2}</sup> mod {N} = {powMod(a, t.r! / 2, N)}, and</p>
                        <p className="mt-1 font-mono text-[13.5px]">gcd({powMod(a, t.r! / 2, N)} − 1, {N}) = {t.factors[0]}, gcd({powMod(a, t.r! / 2, N)} + 1, {N}) = {t.factors[1]}</p>
                        <p className="mt-2 text-lg font-bold text-ok">{N} = {t.factors[0]} × {t.factors[1]}</p>
                      </div>
                    ) : (
                      <p className="mt-1 text-muted">{t.why}</p>
                    )}
                  </li>
                ))}
              </ul>
            </Pane>
          )}
          {done && <p className="text-center text-[13px] text-muted">Factored after {attempts.length - attempts.indexOf(done)} measurement{attempts.length - attempts.indexOf(done) > 1 ? "s" : ""}. On a real quantum computer each measurement is a fresh run of the circuit.</p>}
        </>
      )}
    </div>
  );
}

function Bars({ values, max, highlightEvery, height, label }: { values: number[]; max: number; highlightEvery: number; height: number; label: (x: number, v: number) => string }) {
  const w = 100 / values.length;
  return (
    <div>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
        {values.map((v, x) => {
          const h = Math.max(1.5, (v / max) * (height - 4));
          return <rect key={x} x={x * w + w * 0.12} y={height - h} width={w * 0.76} height={h} rx={0.4} className={x % highlightEvery === 0 ? "fill-accent" : "fill-[var(--border-strong)]"}><title>{label(x, v)}</title></rect>;
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-faint"><span>x = 0</span><span>highlighted: x = 0, {highlightEvery}, {highlightEvery * 2}… where f(x) = 1</span><span>x = {values.length - 1}</span></div>
    </div>
  );
}

function Spectrum({ P, r, marks }: { P: Float64Array; r: number; marks: number[] }) {
  const BINS = Math.min(P.length, 240);
  const per = P.length / BINS;
  const bins = Array.from({ length: BINS }, (_, b) => { let s = 0; for (let i = Math.floor(b * per); i < Math.floor((b + 1) * per); i++) s += P[i]; return s; });
  const max = Math.max(...bins);
  const H = 120;
  return (
    <div>
      <svg viewBox={`0 0 ${BINS} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height: H }}>
        {bins.map((v, b) => { const h = (v / max) * (H - 6); return h > 0.3 ? <rect key={b} x={b + 0.1} y={H - h} width={0.8} height={h} className="fill-accent" /> : null; })}
        {marks.map((y, i) => <line key={i} x1={y / per + 0.5} x2={y / per + 0.5} y1={0} y2={H} className={i === 0 ? "stroke-ok" : "stroke-ok/40"} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />)}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-faint"><span>y = 0</span><span>{r} peaks{marks.length ? " · green line = your measurement" : ""}</span><span>y = {P.length - 1}</span></div>
    </div>
  );
}
