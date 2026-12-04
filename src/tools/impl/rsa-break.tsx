"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Check, KeyRound, LockOpen, Play, RefreshCw, Square, Unlock } from "lucide-react";
import { Button, Pane, Status, TextInput } from "@/components/ui/kit";
import { bitLength, fermat, gcd, humanLog10Seconds, humanSeconds, isProbablePrime, makeRsaKey, modInv, modPow, pollardRho } from "@/lib/numtheory";

/* Textbook RSA on deliberately tiny keys, so you can watch the private key fall out of the public one.
   Real keys use 2048+ bits and padding (OAEP/PSS); the extrapolation at the bottom shows why this doesn't scale. */

const SIZES = [32, 48, 64, 72, 80, 88, 96];
const parseBig = (s: string) => {
  const t = s.trim().replace(/[\s_,]/g, "");
  if (!t) return null;
  try {
    return BigInt(/^[0-9a-f]+$/i.test(t) && /[a-f]/i.test(t) && !t.startsWith("0x") ? `0x${t}` : t);
  } catch {
    return null;
  }
};

function encryptText(msg: string, n: bigint, e: bigint) {
  const bytes = new TextEncoder().encode(msg);
  const chunk = Math.max(1, Math.floor((bitLength(n) - 1) / 8));
  const out: bigint[] = [];
  for (let i = 0; i < bytes.length; i += chunk) {
    let m = 0n;
    for (const b of bytes.subarray(i, i + chunk)) m = (m << 8n) | BigInt(b);
    out.push(modPow(m, e, n));
  }
  return { blocks: out, chunk };
}
function decryptText(blocks: bigint[], d: bigint, n: bigint, chunk: number, lastLen: number) {
  const bytes: number[] = [];
  blocks.forEach((c, i) => {
    let m = modPow(c, d, n);
    const len = i === blocks.length - 1 ? lastLen : chunk;
    const part: number[] = [];
    for (let k = 0; k < len; k++) {
      part.unshift(Number(m & 0xffn));
      m >>= 8n;
    }
    bytes.push(...part);
  });
  return new TextDecoder().decode(new Uint8Array(bytes));
}

type Run = { bits: number; ms: number; iterations: number; method: string };
type Result = { p: bigint; q: bigint; d: bigint; phi: bigint; ms: number; iterations: number; method: string };

export default function RsaBreak() {
  const [bits, setBits] = useState(64);
  const [nIn, setNIn] = useState("");
  const [eIn, setEIn] = useState("65537");
  const [msg, setMsg] = useState("attack at dawn");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ iterations: 0, ms: 0, method: "" });
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  const [runs, setRuns] = useState<Run[]>([]);
  const abort = useRef<AbortController | null>(null);

  function generate(b = bits) {
    abort.current?.abort();
    const k = makeRsaKey(b);
    setNIn(k.n.toString());
    setEIn(k.e.toString());
    setResult(null);
    setErr("");
  }
  useEffect(() => generate(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const n = parseBig(nIn);
  const e = parseBig(eIn);
  const nBits = n ? bitLength(n) : 0;
  const enc = useMemo(() => (n && e && n > 255n ? encryptText(msg, n, e) : null), [msg, n, e]);
  const lastLen = (() => {
    const len = new TextEncoder().encode(msg).length;
    return enc ? len - (enc.blocks.length - 1) * enc.chunk : 0;
  })();

  async function crack() {
    if (!n || !e) return;
    setErr("");
    setResult(null);
    if (n < 4n) return setErr("n is too small.");
    if (isProbablePrime(n)) return setErr("n is prime, so it isn't an RSA modulus (it must be p × q).");
    const ac = new AbortController();
    abort.current = ac;
    setRunning(true);
    const t0 = performance.now();
    let method = "Fermat";
    try {
      const report = (p: { iterations: number; method: string }) => setProgress({ iterations: p.iterations, ms: performance.now() - t0, method: p.method === "rho" ? "Pollard's rho" : "Fermat" });
      let f = await fermat(n, 20000, { signal: ac.signal, onProgress: report });
      let iterations = 20000;
      if (!f) {
        method = "Pollard's rho";
        let it = 0;
        f = await pollardRho(n, { signal: ac.signal, onProgress: (p) => { it = p.iterations; report(p); } });
        iterations = it;
      }
      const p = f < n / f ? f : n / f;
      const q = n / p;
      const phi = (p - 1n) * (q - 1n);
      if (gcd(e, phi) !== 1n) throw new Error("e shares a factor with φ(n), so this isn't a valid RSA key, but n is factored.");
      const d = modInv(e, phi);
      const ms = performance.now() - t0;
      setResult({ p, q, d, phi, ms, iterations, method });
      setRuns((r) => [...r.filter((x) => x.bits !== nBits), { bits: nBits, ms, iterations, method }].sort((a, b) => a.bits - b.bits));
    } catch (x) {
      if ((x as Error).name !== "AbortError") setErr((x as Error).message);
    } finally {
      setRunning(false);
    }
  }

  const decrypted = result && enc && n ? decryptText(enc.blocks, result.d, n, enc.chunk, lastLen) : "";
  // Extrapolate: rho needs ~√p steps; p ≈ 2^(bits/2), so ~2^(bits/4) steps
  const rhoRuns = runs.filter((r) => r.method !== "Fermat" && r.ms > 20);
  const rate = rhoRuns.length ? (rhoRuns.reduce((s, r) => s + r.iterations / r.ms, 0) / rhoRuns.length) * 1000 : 2e6;
  const rhoLog10Seconds = (b: number) => (b / 4) * Math.LOG10E * Math.LN2 - Math.log10(Math.max(rate, 1));

  return (
    <div className="space-y-4">
      {/* 1. key */}
      <Pane title={<span className="flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" /> 1 · The public key</span>} actions={<Button size="sm" variant="ghost" onClick={() => generate()} disabled={running}><RefreshCw className="h-3.5 w-3.5" /> New key</Button>}>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12px] font-medium text-muted">Key size</span>
            {SIZES.map((b) => (
              <button key={b} disabled={running} onClick={() => { setBits(b); generate(b); }} className={clsx("rounded-full border px-2.5 py-0.5 text-[12px] tabular-nums transition", b === bits ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:border-border-strong hover:text-fg")}>{b}-bit</button>
            ))}
          </div>
          <label className="block">
            <span className="mb-1 flex justify-between text-[12px] text-muted"><span>Modulus n = p × q</span><span className="tabular-nums">{nBits} bits</span></span>
            <TextInput value={nIn} onChange={(x) => { setNIn(x.target.value); setResult(null); }} className="w-full font-mono" spellCheck={false} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] text-muted">Public exponent e</span>
            <TextInput value={eIn} onChange={(x) => { setEIn(x.target.value); setResult(null); }} className="w-40 font-mono" />
          </label>
          <p className="text-[12px] text-faint">You can paste your own n and e (decimal or hex). Only n and e are public: the attacker&apos;s job is to find p and q.</p>
        </div>
      </Pane>

      {/* message */}
      <Pane title="Someone encrypts a secret with it">
        <div className="space-y-2 p-4">
          <TextInput value={msg} onChange={(x) => setMsg(x.target.value)} className="w-full" maxLength={120} />
          {enc ? (
            <div className="rounded-lg bg-surface-2 p-3 font-mono text-[12px] break-all text-muted">{enc.blocks.map((b) => b.toString(16)).join(" ")}</div>
          ) : (
            <p className="text-[12px] text-faint">Enter a valid n and e to encrypt.</p>
          )}
        </div>
      </Pane>

      {/* 2. crack */}
      <div className="flex flex-wrap items-center gap-3">
        {!running ? (
          <Button variant="primary" onClick={crack} disabled={!n || !e} className="!h-10 !px-5"><Play className="h-4 w-4" /> Break the key</Button>
        ) : (
          <Button onClick={() => abort.current?.abort()} className="!h-10 !px-5"><Square className="h-4 w-4" /> Stop</Button>
        )}
        {running && (
          <div className="flex items-center gap-3 text-[13px] text-muted">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" /></span>
            {progress.method || "Starting"} · {progress.iterations.toLocaleString()} steps · {(progress.ms / 1000).toFixed(1)} s
          </div>
        )}
        {nBits > 88 && !running && !result && <span className="text-[12px] text-warn">Keys over 88 bits can take a few minutes.</span>}
      </div>
      {err && <Status kind="error">{err}</Status>}

      {result && n && e && (
        <Pane title={<span className="flex items-center gap-1.5 text-ok"><LockOpen className="h-3.5 w-3.5" /> 2 · Private key recovered in {humanSeconds(result.ms / 1000)}</span>}>
          <div className="divide-y divide-border">
            {[
              ["p", result.p.toString(), `${bitLength(result.p)}-bit prime`],
              ["q", result.q.toString(), `${bitLength(result.q)}-bit prime`],
              ["φ(n) = (p−1)(q−1)", result.phi.toString(), ""],
              ["d = e⁻¹ mod φ(n)", result.d.toString(), "the private key"],
            ].map(([k, v, note], i) => (
              <div key={k} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5" style={{ animation: `alt-pop .4s ease-out ${i * 0.12}s both` }}>
                <Check className="h-3.5 w-3.5 shrink-0 self-center text-ok" />
                <span className="w-36 shrink-0 text-[12.5px] text-muted">{k}</span>
                <span className="min-w-0 flex-1 font-mono text-[13px] break-all">{v}</span>
                {note && <span className="text-[11.5px] text-faint">{note}</span>}
              </div>
            ))}
            <div className="flex items-center gap-2 bg-ok/8 px-4 py-3" style={{ animation: "alt-pop .4s ease-out .5s both" }}>
              <Unlock className="h-4 w-4 text-ok" />
              <span className="text-[12.5px] text-muted">Decrypted message:</span>
              <span className="font-mono text-[14px] font-semibold">{decrypted}</span>
            </div>
          </div>
          <p className="border-t border-border px-4 py-2 text-[11.5px] text-faint">Method: {result.method}, {result.iterations.toLocaleString()} steps. Fermat&apos;s method is tried first; it is instant when p and q are close together.</p>
        </Pane>
      )}

      {/* 3. extrapolate */}
      <Pane title="3 · So how long for a real RSA-2048 key?">
        <div className="space-y-3 p-4">
          {runs.length ? (
            <>
              <div className="flex flex-wrap gap-2">
                {runs.map((r) => (
                  <span key={r.bits} className="rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-[12px] tabular-nums"><b>{r.bits}-bit</b> <span className="text-muted">{humanSeconds(r.ms / 1000)}</span></span>
                ))}
              </div>
              <p className="text-[13.5px] text-muted">
                Your browser ran about <b className="text-fg">{Math.round(rate).toLocaleString()}</b> steps per second. Pollard&apos;s rho needs roughly 2<sup>bits/4</sup> steps, so every 8 extra bits makes it ~4× slower. At this speed:
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {[512, 1024, 2048].map((b) => (
                  <div key={b} className="rounded-xl border border-border bg-surface-2 p-3">
                    <div className="text-[12px] text-muted">RSA-{b}</div>
                    <div className="mt-0.5 font-semibold">{humanLog10Seconds(rhoLog10Seconds(b))}</div>
                  </div>
                ))}
              </div>
              <p className="text-[12.5px] text-faint">The best classical algorithm (the number field sieve) is far faster than this, but RSA-2048 still needs millions of years on Earth&apos;s computers. Shor&apos;s algorithm on a large quantum computer would take days. <Link href="/rsa-quantum-break-estimator" className="text-accent hover:underline">See the quantum estimate →</Link></p>
            </>
          ) : (
            <p className="text-[13.5px] text-muted">Break a key or two above to measure your browser&apos;s speed, then see how it scales.</p>
          )}
        </div>
      </Pane>
      <p className="text-xs text-faint">Educational demo using textbook RSA (no padding) on toy-sized keys. Everything runs locally in your browser.</p>
    </div>
  );
}
