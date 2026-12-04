"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Atom, Cpu, Eye, EyeOff, RefreshCw, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { Button, CopyButton, Pane, Segmented, Status, TextInput } from "@/components/ui/kit";
import { loadZxcvbn } from "@/lib/zxcvbn";
import { humanSeconds } from "@/lib/numtheory";

/* eslint-disable @typescript-eslint/no-explicit-any */

/* Grover's algorithm searches N possibilities in about (π/4)·√N sequential steps, so it halves the bits of
   security of anything brute-forced. Each Grover step runs the password hash as a quantum circuit, which is far
   slower than a GPU hash, and the steps can't be split across machines efficiently (k machines → only √k faster). */

type Hw = "optimistic" | "plausible";
const QUANTUM_RATE: Record<Hw, number> = { optimistic: 1e6, plausible: 1e3 }; // fast-hash oracle calls / second
const SCENARIOS = [
  { id: "fast", name: "Leaked fast hash", hint: "MD5, SHA-1, SHA-256, NTLM", classical: 1e10, qFactor: 1 },
  { id: "slow", name: "Leaked slow hash", hint: "bcrypt, scrypt, Argon2, PBKDF2", classical: 1e4, qFactor: 1e-6 },
  { id: "online", name: "Online login form", hint: "rate limited by the server", classical: 100 / 3600, qFactor: 0 },
] as const;

const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+?";
function strongPassword(bits = 160) {
  const n = Math.ceil(bits / Math.log2(CHARSET.length));
  const r = crypto.getRandomValues(new Uint32Array(n));
  return Array.from(r, (x) => CHARSET[x % CHARSET.length]).join("");
}

function verdict(qFastSeconds: number, bits: number, classicalFastSeconds: number) {
  const years = qFastSeconds / 31557600;
  const classicalYears = classicalFastSeconds / 31557600;
  if (years >= 1000 && bits >= 100) return { tone: "ok", Icon: ShieldCheck, title: "Quantum-resistant", text: "Even a future quantum computer running Grover's algorithm against a leaked fast hash would need over a thousand years." } as const;
  if (years >= 1) return { tone: "warn", Icon: ShieldQuestion, title: "Holds up, with caveats", text: "Safe against today's attackers. Against a future quantum attacker it relies on the site storing it with a slow hash (bcrypt, Argon2)." } as const;
  if (classicalYears >= 100) return { tone: "warn", Icon: ShieldQuestion, title: "Strong today, not quantum-resistant", text: "Safe against today's attackers, but Grover's algorithm would find it quickly if a fast hash of it leaked. Add more randomness for long-term safety." } as const;
  return { tone: "bad", Icon: ShieldAlert, title: "Weak", text: "This would fall quickly to classical attackers if the hash leaks, and even faster to a quantum computer." } as const;
}

export default function PqPassword() {
  const [pw, setPw] = useState("correct horse battery staple");
  const [show, setShow] = useState(true);
  const [hw, setHw] = useState<Hw>("optimistic");
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let stop = false;
    loadZxcvbn()
      .then((fn) => !stop && (setR(pw ? fn(pw) : null), setErr("")))
      .catch((e) => !stop && setErr(String(e?.message ?? e)));
    return () => {
      stop = true;
    };
  }, [pw]);

  const guesses = r ? Math.max(1, r.guesses as number) : 1;
  const bits = Math.log2(guesses);
  const groverSteps = (Math.PI / 4) * Math.sqrt(guesses);
  const qBits = Math.max(0, Math.log2(groverSteps));
  const rows = SCENARIOS.map((s) => {
    const classical = guesses / s.classical;
    const quantum = s.qFactor ? groverSteps / (QUANTUM_RATE[hw] * s.qFactor) : classical;
    return { ...s, classical, quantum, faster: classical / quantum };
  });
  const v = verdict(rows[0].quantum, bits, rows[0].classical);
  const needBits = Math.max(0, 128 - bits);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <TextInput value={pw} onChange={(e) => setPw(e.target.value)} type={show ? "text" : "password"} className="!h-12 flex-1 font-mono !text-lg" placeholder="Type a password (it never leaves this page)" autoComplete="off" spellCheck={false} />
        <Button onClick={() => setShow(!show)} className="!h-12" title={show ? "Hide" : "Show"}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
        <Button onClick={() => setPw(strongPassword())} className="!h-12" title="Generate a 160-bit password"><RefreshCw className="h-4 w-4" /><span className="hidden sm:inline">Generate</span></Button>
      </div>
      {err && <Status kind="error">Couldn’t load the strength model: {err}</Status>}

      {r && (
        <>
          <div className={clsx("flex items-start gap-3 rounded-xl border p-4", v.tone === "ok" ? "border-ok/30 bg-ok/8" : v.tone === "warn" ? "border-warn/30 bg-warn/8" : "border-bad/30 bg-bad/8")}>
            <v.Icon className={clsx("mt-0.5 h-6 w-6 shrink-0", v.tone === "ok" ? "text-ok" : v.tone === "warn" ? "text-warn" : "text-bad")} />
            <div className="min-w-0">
              <p className="font-semibold">{v.title}</p>
              <p className="mt-0.5 text-[13.5px] text-muted">{v.text}</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <BitsCard icon={<Cpu className="h-4 w-4" />} label="Classical security" bits={bits} note={`≈ ${guesses.toExponential(2)} guesses (zxcvbn estimate)`} />
            <BitsCard icon={<Atom className="h-4 w-4" />} label="After Grover's algorithm" bits={qBits} note={`≈ ${groverSteps.toExponential(2)} sequential quantum steps`} quantum />
          </div>

          <Pane title="Time to crack" actions={<Segmented size="sm" value={hw} onChange={setHw} options={[["optimistic", "Fast quantum HW"], ["plausible", "Realistic quantum HW"]]} />}>
            <div className="divide-y divide-border">
              <div className="hidden grid-cols-[1.3fr_1fr_1fr] gap-3 px-4 py-2 text-[11px] font-semibold tracking-wide text-faint uppercase sm:grid">
                <span>If the attacker has…</span><span>Classical (GPU cluster)</span><span>Quantum (Grover)</span>
              </div>
              {rows.map((x) => (
                <div key={x.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[1.3fr_1fr_1fr] sm:gap-3">
                  <div>
                    <p className="text-[13.5px] font-medium">{x.name}</p>
                    <p className="text-[12px] text-faint">{x.hint}</p>
                  </div>
                  <p className="text-[13.5px]"><span className="text-faint sm:hidden">Classical: </span><span className="font-semibold">{humanSeconds(x.classical)}</span></p>
                  <p className="text-[13.5px]">
                    <span className="text-faint sm:hidden">Quantum: </span>
                    <span className={clsx("font-semibold", x.quantum < 31557600 ? "text-bad" : x.quantum < 31557600 * 1000 ? "text-warn" : "text-ok")}>{humanSeconds(x.quantum)}</span>
                    {x.qFactor === 0 && <span className="block text-[11.5px] text-faint">No quantum speed-up: the server limits attempts.</span>}
                    {x.qFactor !== 0 && x.faster > 1 && <span className="block text-[11.5px] text-faint">{x.faster >= 1e9 ? `~10^${Math.floor(Math.log10(x.faster))}×` : x.faster >= 1e6 ? `~${Math.round(x.faster / 1e6)} million×` : `${Math.round(x.faster).toLocaleString()}×`} faster</span>}
                    {x.qFactor !== 0 && x.faster <= 1 && <span className="block text-[11.5px] text-faint">Slower than a GPU at this size</span>}
                  </p>
                </div>
              ))}
            </div>
          </Pane>

          <div className="grid gap-4 lg:grid-cols-2">
            <Pane title="How to make it quantum-safe">
              <div className="space-y-2 p-4 text-[13.5px] text-muted">
                {needBits > 0 ? (
                  <p>Aim for <b className="text-fg">128 bits</b> of entropy (64 bits even after Grover). You need about <b className="text-fg">{Math.ceil(needBits)} more bits</b>: roughly {Math.ceil(needBits / 12.9)} more random words, or {Math.ceil(needBits / Math.log2(94))} more random characters.</p>
                ) : (
                  <p className="text-ok">This already has 128+ bits of estimated entropy, which keeps at least 64 bits after Grover.</p>
                )}
                <p>• Random beats clever: real attacks use dictionaries and patterns, so the classical estimate above already accounts for them.</p>
                <p>• Online logins aren&apos;t affected by quantum computers; the server&apos;s rate limit still applies.</p>
                <p>• Use a password manager and turn on 2FA. Passkeys avoid the problem entirely.</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button size="sm" variant="primary" onClick={() => setPw(strongPassword())}><RefreshCw className="h-3.5 w-3.5" /> Generate a 160-bit password</Button>
                  <CopyButton text={pw} />
                </div>
              </div>
            </Pane>
            <Pane title="How this is calculated">
              <div className="space-y-2 p-4 text-[12.5px] leading-relaxed text-muted">
                <p><b className="text-fg">Classical guesses</b> come from zxcvbn, which models dictionary words, names, dates, keyboard patterns and l33t substitutions.</p>
                <p><b className="text-fg">Grover&apos;s algorithm</b> needs about (π/4)·√N steps to search N possibilities: a quadratic speed-up that halves the bits of security. Unlike GPUs, those steps can&apos;t be spread across many machines efficiently.</p>
                <p><b className="text-fg">Quantum hardware:</b> &ldquo;fast&rdquo; assumes a future fault-tolerant machine evaluating a fast hash 10⁶ times a second, &ldquo;realistic&rdquo; 10³ times. Slow hashes cost about a million times more per step. Both are assumptions, not measurements: no machine today can do this.</p>
              </div>
            </Pane>
          </div>
        </>
      )}
      <p className="text-xs text-faint">Analysed locally in your browser. Nothing you type is sent anywhere.</p>
    </div>
  );
}

function BitsCard({ icon, label, bits, note, quantum }: { icon: React.ReactNode; label: string; bits: number; note: string; quantum?: boolean }) {
  const pct = Math.min(100, (bits / 128) * 100);
  const tone = bits >= 64 ? "bg-ok" : bits >= 40 ? "bg-warn" : "bg-bad";
  return (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
      <div className="flex items-center gap-1.5 text-[12px] font-medium text-muted">{icon} {label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="text-3xl font-bold tabular-nums">{bits.toFixed(0)}</span>
        <span className="text-sm text-muted">bits</span>
      </div>
      <div className="relative mt-3 h-2 rounded-full bg-surface-3">
        <div className={clsx("h-full rounded-full transition-all duration-500", tone, quantum && "opacity-90")} style={{ width: `${pct}%` }} />
        <span className="absolute top-[-3px] h-[14px] w-px bg-fg/40" style={{ left: "50%" }} title="64 bits" />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-faint"><span>{note}</span><span>128-bit target</span></div>
    </div>
  );
}
