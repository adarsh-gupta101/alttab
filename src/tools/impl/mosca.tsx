"use client";

import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { Pane } from "@/components/ui/kit";

/* Mosca's theorem: if x + y > z you are already in trouble, where
   x = how long the data must stay secret, y = how long migration takes, z = years until a
   cryptographically relevant quantum computer (CRQC) exists. Traffic recorded today can be
   decrypted once z arrives ("harvest now, decrypt later"). */

const NOW = new Date().getFullYear();
const DATA: [string, number][] = [["Session data", 1], ["Payments", 7], ["Trade secrets", 15], ["Health records", 30], ["Government secrets", 50]];
const MIGRATION: [string, number][] = [["Startup", 2], ["Mid-size company", 4], ["Enterprise", 7], ["Bank / government", 10]];
const CRQC: [string, number][] = [["Aggressive", 2030], ["Middle", 2035], ["Conservative", 2040]];

function Slider({ label, value, onChange, min, max, suffix, presets, presetLabel }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; suffix: string; presets: [string, number][]; presetLabel?: (v: number) => string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium">{label}</span>
        <span className="text-lg font-bold tabular-nums">{value} <span className="text-[12px] font-normal text-muted">{suffix}</span></span>
      </div>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-[var(--accent)]" />
      <div className="flex flex-wrap gap-1.5">
        {presets.map(([k, v]) => (
          <button key={k} onClick={() => onChange(v)} className={clsx("rounded-full border px-2 py-0.5 text-[11.5px] transition", v === value ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:text-fg")}>{k} · {presetLabel ? presetLabel(v) : v}</button>
        ))}
      </div>
    </div>
  );
}

export default function Mosca() {
  const [x, setX] = useState(15);
  const [y, setY] = useState(5);
  const [crqc, setCrqc] = useState(2035);
  const z = crqc - NOW;
  const exposedFrom = crqc - x; // data created after this year is still secret when the CRQC arrives
  const startBy = NOW + z - x - y; // latest year to start migrating
  const atRisk = x + y > z;
  const late = NOW - startBy;

  // timeline
  const end = Math.max(NOW + y + x, crqc) + 2;
  const pos = (yr: number) => ((yr - NOW) / (end - NOW)) * 100;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4 shadow-card"><Slider label="x · Data must stay secret for" value={x} onChange={setX} min={0} max={60} suffix="years" presets={DATA} /></div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-card"><Slider label="y · Migrating your systems takes" value={y} onChange={setY} min={1} max={15} suffix="years" presets={MIGRATION} /></div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-card"><Slider label="z · Quantum computer breaks RSA in" value={crqc} onChange={setCrqc} min={NOW + 1} max={2050} suffix={`(${z} yrs)`} presets={CRQC} presetLabel={(v) => String(v)} /></div>
      </div>

      <div className={clsx("flex items-start gap-3 rounded-xl border p-4", atRisk ? "border-bad/30 bg-bad/8" : late > -3 ? "border-warn/30 bg-warn/8" : "border-ok/30 bg-ok/8")}>
        {atRisk ? <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-bad" /> : late > -3 ? <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-warn" /> : <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-ok" />}
        <div className="min-w-0">
          <p className="text-lg font-semibold">
            {atRisk ? `At risk: x + y = ${x + y} years, but you only have ${z}` : late > -3 ? `Start now: you have ${-late} year${-late === 1 ? "" : "s"} of slack` : `On track if you start by ${startBy}`}
          </p>
          <p className="mt-1 text-[13.5px] text-muted">
            {atRisk
              ? <>You needed to start migrating in <b className="text-fg">{startBy}</b>, {late} year{late === 1 ? "" : "s"} ago. Anything encrypted with RSA or elliptic curves from <b className="text-fg">{Math.max(exposedFrom, NOW - 30)}</b> onward that an attacker records can be decrypted in {crqc}, while it still matters.</>
              : <>Your data stays protected if migration to post-quantum crypto is finished by <b className="text-fg">{exposedFrom}</b>. That means starting by <b className="text-fg">{startBy}</b>.</>}
          </p>
        </div>
      </div>

      <Pane title="Timeline">
        <div className="px-4 pt-10 pb-12">
          <div className="relative h-16">
            {/* migration */}
            <div className="absolute top-0 h-6 rounded-md bg-accent/80" style={{ left: 0, width: `${pos(NOW + y)}%` }} />
            <span className="absolute -top-6 text-[11.5px] font-medium text-accent" style={{ left: 0 }}>Migrating · {NOW}–{NOW + y}</span>
            {/* data life of data encrypted at the end of migration */}
            <div className={clsx("absolute top-9 h-6 rounded-md", atRisk ? "bg-bad/70" : "bg-ok/70")} style={{ left: 0, width: `${pos(NOW + y + x)}%` }} />
            <span className="absolute top-[3.9rem] text-[11.5px] text-muted" style={{ left: 0 }}>Data encrypted until {NOW + y} must stay secret until {NOW + y + x}</span>
            {/* CRQC */}
            <div className="absolute -top-3 bottom-[-0.75rem] w-0.5 bg-bad" style={{ left: `${pos(crqc)}%` }} />
            <span className="absolute -top-8 -translate-x-1/2 rounded bg-bad px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white" style={{ left: `clamp(3rem, ${pos(crqc)}%, calc(100% - 3rem))` }}>Q-day {crqc}</span>
          </div>
          <div className="mt-6 flex justify-between text-[11px] text-faint tabular-nums"><span>{NOW}</span><span>{Math.round((NOW + end) / 2)}</span><span>{end}</span></div>
        </div>
      </Pane>

      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Where to start">
          <ol className="list-decimal space-y-1.5 py-4 pr-4 pl-9 text-[13.5px] text-muted">
            <li><b className="text-fg">Inventory</b> where you use RSA, ECDH, ECDSA and DH: TLS, VPNs, SSH, code signing, JWTs, databases, backups. <Link href="/quantum-safe-checker" className="text-accent hover:underline">Check a config →</Link></li>
            <li><b className="text-fg">Protect data in transit first:</b> enable hybrid X25519 + ML-KEM key exchange in TLS and SSH. It stops harvest-now-decrypt-later today.</li>
            <li><b className="text-fg">Use 256-bit symmetric keys</b> (AES-256) for data at rest that must last decades.</li>
            <li><b className="text-fg">Plan signatures:</b> ML-DSA certificates and code signing as vendors support them.</li>
            <li><b className="text-fg">Build crypto-agility</b> so algorithms can be swapped by configuration, not rewrites.</li>
          </ol>
        </Pane>
        <Pane title="About these numbers">
          <div className="space-y-2 p-4 text-[12.5px] leading-relaxed text-muted">
            <p>Michele Mosca&apos;s rule: if <b className="text-fg">x + y &gt; z</b>, data protected today will be exposed while it still matters, because attackers can record encrypted traffic now and decrypt it later.</p>
            <p>Nobody knows z. Expert surveys put a meaningful chance on a cryptographically relevant quantum computer within 10–15 years, and resource estimates for breaking RSA-2048 dropped about 20× between 2019 and 2025. NIST plans to deprecate RSA and ECC in 2030 and disallow them in 2035.</p>
            <p><Link href="/rsa-quantum-break-estimator" className="text-accent hover:underline">How many qubits does it take? →</Link></p>
          </div>
        </Pane>
      </div>
    </div>
  );
}
