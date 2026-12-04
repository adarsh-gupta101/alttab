"use client";

import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowRight, Atom, Cpu, ShieldAlert, ShieldCheck } from "lucide-react";
import { Pane, Segmented } from "@/components/ui/kit";
import { gnfsLog2, humanLog10Seconds } from "@/lib/numtheory";

/* Published resource estimates, scaled for other key sizes. Sources:
   - RSA-250 (829 bits) was factored in 2020 with ~2,700 core-years of GNFS (Boudot et al.).
   - Gidney (2025): RSA-2048 with fewer than a million noisy qubits in under a week.
   - Gidney & Ekerå (2019): ~3n logical qubits for n-bit RSA; 20 million noisy qubits, 8 hours.
   - Roetteler et al. (2017): 9n + 2⌈log₂n⌉ + 10 logical qubits for an n-bit elliptic curve.
   - Webber et al. (2022): 256-bit ECC in a day with ~13 million physical qubits. */

type Alg = { id: string; family: "rsa" | "ecc"; bits: number; name: string; classicalBits: number; use: string };
const ALGS: Alg[] = [
  { id: "rsa1024", family: "rsa", bits: 1024, name: "RSA-1024", classicalBits: 80, use: "Legacy; already disallowed" },
  { id: "rsa2048", family: "rsa", bits: 2048, name: "RSA-2048", classicalBits: 112, use: "Most TLS certificates, SSH keys, code signing" },
  { id: "rsa3072", family: "rsa", bits: 3072, name: "RSA-3072", classicalBits: 128, use: "Higher-assurance keys" },
  { id: "rsa4096", family: "rsa", bits: 4096, name: "RSA-4096", classicalBits: 152, use: "PGP, long-lived CA roots" },
  { id: "p256", family: "ecc", bits: 256, name: "ECC P-256 / X25519", classicalBits: 128, use: "Modern TLS key exchange, ECDSA, Bitcoin" },
  { id: "p384", family: "ecc", bits: 384, name: "ECC P-384", classicalBits: 192, use: "Government Suite B / CNSA 1.0" },
  { id: "p521", family: "ecc", bits: 521, name: "ECC P-521", classicalBits: 256, use: "Rarely used" },
];

const TODAY_PHYSICAL = 1_500; // order of magnitude of the largest published (noisy) devices
const YEAR = 31557600;

function estimate(a: Alg) {
  if (a.family === "rsa") {
    const logical = 3 * a.bits + Math.ceil(0.002 * a.bits * Math.log2(a.bits));
    const physical = 1e6 * (a.bits / 2048);
    const seconds = 7 * 86400 * (a.bits / 2048) ** 3;
    // GNFS cost relative to RSA-250's 2,700 core-years
    const coreYearsLog10 = Math.log10(2700) + (gnfsLog2(a.bits) - gnfsLog2(829)) * Math.LOG10E * Math.LN2;
    return { logical, physical, seconds, coreYearsLog10 };
  }
  const logical = 9 * a.bits + 2 * Math.ceil(Math.log2(a.bits)) + 10;
  const physical = 13e6 * (a.bits / 256);
  const seconds = 86400 * (a.bits / 256) ** 3;
  // Pollard rho: ~√(π·n/4) group operations, ~10^7 per core-second
  const opsLog10 = (a.bits / 2) * Math.LOG10E * Math.LN2 + Math.log10(Math.sqrt(Math.PI / 4));
  const coreYearsLog10 = opsLog10 - 7 - Math.log10(YEAR);
  return { logical, physical, seconds, coreYearsLog10 };
}

const fmtQ = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} million` : n.toLocaleString());

export default function RsaQuantum() {
  const [id, setId] = useState("rsa2048");
  const [family, setFamily] = useState<"rsa" | "ecc">("rsa");
  const a = ALGS.find((x) => x.id === id)!;
  const e = estimate(a);
  const gap = Math.log10(e.physical / TODAY_PHYSICAL);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={family} onChange={(f) => { setFamily(f); setId(f === "rsa" ? "rsa2048" : "p256"); }} options={[["rsa", "RSA"], ["ecc", "Elliptic curve"]]} />
        <Segmented value={id} onChange={setId} options={ALGS.filter((x) => x.family === family).map((x) => [x.id, x.family === "rsa" ? `${x.bits}-bit` : x.name.replace("ECC ", "").replace(" / X25519", "")] as [string, string])} />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-ok/30 bg-ok/6 p-4">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ok"><Cpu className="h-4 w-4" /> Classical computers</div>
          <p className="mt-2 text-2xl font-bold">{humanLog10Seconds(e.coreYearsLog10 + Math.log10(YEAR) - 6)}</p>
          <p className="text-[12.5px] text-muted">with a million CPU cores ({a.family === "rsa" ? "number field sieve" : "Pollard's rho"}), about 10<sup>{Math.round(e.coreYearsLog10)}</sup> core-years. {a.classicalBits}-bit classical security.</p>
          <p className="mt-2 flex items-center gap-1.5 text-[12.5px] font-medium text-ok"><ShieldCheck className="h-3.5 w-3.5" /> {a.bits <= 1024 && a.family === "rsa" ? "Within reach of a nation-state" : "Safe from classical attack"}</p>
        </div>
        <div className="rounded-xl border border-bad/30 bg-bad/6 p-4">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-bad"><Atom className="h-4 w-4" /> A large quantum computer (Shor&apos;s algorithm)</div>
          <p className="mt-2 text-2xl font-bold">≈ {humanLog10Seconds(Math.log10(e.seconds))}</p>
          <p className="text-[12.5px] text-muted">with ~{fmtQ(e.physical)} physical qubits ({e.logical.toLocaleString()} error-corrected logical qubits).</p>
          <p className="mt-2 flex items-center gap-1.5 text-[12.5px] font-medium text-bad"><ShieldAlert className="h-3.5 w-3.5" /> Broken once that machine exists</p>
        </div>
      </div>

      <Pane title="How far away is that machine?">
        <div className="space-y-3 p-4">
          <QubitBar label="Largest machines today (noisy)" value={TODAY_PHYSICAL} max={e.physical * 3} tone="bg-faint" />
          <QubitBar label={`Needed to break ${a.name}`} value={e.physical} max={e.physical * 3} tone="bg-bad" />
          <p className="text-[12.5px] text-muted">
            Today&apos;s devices are about <b className="text-fg">{Math.round(10 ** gap).toLocaleString()}×</b> too small, and their qubits are too error-prone to run Shor&apos;s algorithm on real keys. Estimates have been falling fast:
            RSA-2048 went from 20 million qubits (2019) to under a million (2025). Data encrypted today can be stored now and decrypted later (&ldquo;harvest now, decrypt later&rdquo;).
          </p>
        </div>
      </Pane>

      <Pane title="All key sizes compared">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="border-b border-border text-left text-[11px] font-semibold tracking-wide text-faint uppercase">
                <th className="px-4 py-2">Algorithm</th><th className="px-4 py-2">Classical</th><th className="px-4 py-2">Logical qubits</th><th className="px-4 py-2">Physical qubits</th><th className="px-4 py-2">Quantum time</th>
              </tr>
            </thead>
            <tbody>
              {ALGS.map((x) => {
                const y = estimate(x);
                return (
                  <tr key={x.id} onClick={() => { setFamily(x.family); setId(x.id); }} className={clsx("cursor-pointer border-b border-border last:border-0 hover:bg-surface-2", x.id === id && "bg-accent-soft/60")}>
                    <td className="px-4 py-2"><span className="font-medium">{x.name}</span><span className="block text-[11.5px] text-faint">{x.use}</span></td>
                    <td className="px-4 py-2 tabular-nums">{x.classicalBits}-bit</td>
                    <td className="px-4 py-2 tabular-nums">{y.logical.toLocaleString()}</td>
                    <td className="px-4 py-2 tabular-nums">~{fmtQ(y.physical)}</td>
                    <td className="px-4 py-2 tabular-nums">{humanLog10Seconds(Math.log10(y.seconds))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border px-4 py-2 text-[11.5px] text-faint">Bigger keys barely help: doubling RSA&apos;s size only about doubles the qubits needed. Figures scale published estimates (Gidney 2025; Gidney &amp; Ekerå 2019; Roetteler et al. 2017; Webber et al. 2022) and are rough.</p>
      </Pane>

      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="What to do">
          <ul className="space-y-2 p-4 text-[13.5px] text-muted">
            <li>• <b className="text-fg">Key exchange:</b> switch to hybrid <b className="text-fg">X25519 + ML-KEM-768</b> (already the default in Chrome, Firefox and Cloudflare).</li>
            <li>• <b className="text-fg">Signatures:</b> plan for <b className="text-fg">ML-DSA</b> (FIPS 204) or SLH-DSA (FIPS 205) certificates and code signing.</li>
            <li>• <b className="text-fg">Symmetric crypto is fine:</b> AES-256 and SHA-256 stay secure; Grover only halves their strength.</li>
            <li>• NIST plans to deprecate RSA and ECC in 2030 and disallow them by 2035 (NIST IR 8547).</li>
          </ul>
        </Pane>
        <Pane title="Try it yourself">
          <div className="grid gap-1.5 p-3">
            {[
              ["/rsa-toy-key-breaker", "Break a small RSA key in your browser"],
              ["/shor-algorithm-simulator", "Watch Shor's algorithm factor a number"],
              ["/rsa-weak-key-tester", "Test your RSA public keys for known weaknesses"],
              ["/ml-kem-playground", "Try ML-KEM, the quantum-safe replacement"],
              ["/quantum-risk-calculator", "Is your data at risk? (Mosca's theorem)"],
            ].map(([href, text]) => (
              <Link key={href} href={href} className="group flex items-center justify-between rounded-lg px-3 py-2 text-[13.5px] hover:bg-surface-2">
                {text} <ArrowRight className="h-3.5 w-3.5 text-faint transition group-hover:translate-x-0.5 group-hover:text-accent" />
              </Link>
            ))}
          </div>
        </Pane>
      </div>
    </div>
  );
}

function QubitBar({ label, value, max, tone }: { label: string; value: number; max: number; tone: string }) {
  // log scale from 10 to max
  const pct = Math.max(1.5, ((Math.log10(Math.max(value, 10)) - 1) / (Math.log10(max) - 1)) * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between gap-3 text-[12.5px]"><span className="text-muted">{label}</span><span className="font-semibold tabular-nums">{fmtQ(Math.round(value))}</span></div>
      <div className="h-3 rounded-full bg-surface-3"><div className={clsx("h-full rounded-full transition-all duration-700", tone)} style={{ width: `${Math.min(100, pct)}%` }} /></div>
    </div>
  );
}
