"use client";

import { useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Atom, CheckCircle2, Info, Play, ShieldAlert, Sparkles, XCircle } from "lucide-react";
import { Button, FileDrop, Pane, Status } from "@/components/ui/kit";
import { bitLength, fermat, gcd, isProbablePrime, isqrt, randomPrime, trialDivide } from "@/lib/numtheory";

/* eslint-disable @typescript-eslint/no-explicit-any */
let forgeP: Promise<any> | null = null;
const getForge = () => (forgeP ??= import("node-forge").then((m: any) => m.default ?? m));
const fromForge = (bi: any) => BigInt(`0x${bi.toString(16)}`);

type Key = { label: string; n: bigint; e: bigint; source: string; privateKey?: boolean };
type Level = "ok" | "warn" | "fail" | "info";
type Check = { level: Level; title: string; detail?: string };
type Report = { key: Key; checks: Check[]; factor?: bigint };

/* ───────────── parsing ───────────── */

function sshRsa(b64: string): { n: bigint; e: bigint } {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  let o = 0;
  const read = () => {
    const len = (bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3];
    o += 4;
    const v = bytes.subarray(o, o + len);
    o += len;
    return v;
  };
  const toBig = (v: Uint8Array) => v.reduce((a, b) => (a << 8n) | BigInt(b), 0n);
  const type = new TextDecoder().decode(read());
  if (type !== "ssh-rsa") throw new Error(`${type} is not an RSA key`);
  const e = toBig(read());
  const n = toBig(read());
  return { n, e };
}

async function parseKeys(text: string): Promise<{ keys: Key[]; notes: string[] }> {
  const keys: Key[] = [];
  const notes: string[] = [];
  const forge = await getForge();
  let i = 0;
  const label = (s?: string) => s || `Key ${++i}`;

  for (const m of text.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----[\s\S]*?-----END \1-----/g)) {
    const pem = m[0];
    const kind = m[1];
    try {
      if (kind === "CERTIFICATE") {
        let c: any;
        try {
          c = forge.pki.certificateFromPem(pem);
        } catch (x) {
          if (/OID is not RSA/i.test(String((x as Error).message))) {
            notes.push("A certificate with a non-RSA key (ECDSA or Ed25519) was skipped. Those keys are just as vulnerable to quantum computers.");
            continue;
          }
          throw x;
        }
        const cn = c.subject.getField("CN")?.value;
        keys.push({ label: label(cn ? `Certificate: ${cn}` : undefined), n: fromForge(c.publicKey.n), e: fromForge(c.publicKey.e), source: "X.509 certificate" });
      } else if (kind === "PUBLIC KEY" || kind === "RSA PUBLIC KEY") {
        const k = forge.pki.publicKeyFromPem(pem);
        keys.push({ label: label(), n: fromForge(k.n), e: fromForge(k.e), source: kind === "PUBLIC KEY" ? "SPKI public key" : "PKCS#1 public key" });
      } else if (kind === "RSA PRIVATE KEY" || kind === "PRIVATE KEY") {
        const k = forge.pki.privateKeyFromPem(pem);
        keys.push({ label: label(), n: fromForge(k.n), e: fromForge(k.e), source: "private key", privateKey: true });
      } else if (kind === "CERTIFICATE REQUEST") {
        const r = forge.pki.certificationRequestFromPem(pem);
        keys.push({ label: label("CSR"), n: fromForge(r.publicKey.n), e: fromForge(r.publicKey.e), source: "certificate request" });
      } else notes.push(`Skipped a ${kind.toLowerCase()} block.`);
    } catch (x) {
      notes.push(`Couldn't read a ${kind.toLowerCase()}: ${(x as Error).message}`);
    }
  }
  for (const m of text.matchAll(/ssh-rsa\s+([A-Za-z0-9+/=]{100,})(?:[ \t]+([^\n]+))?/g)) {
    try {
      const k = sshRsa(m[1]);
      keys.push({ label: label(m[2]?.trim() ? `SSH: ${m[2].trim()}` : undefined), ...k, source: "OpenSSH public key" });
    } catch (x) {
      notes.push(`Couldn't read an SSH key: ${(x as Error).message}`);
    }
  }
  for (const m of text.matchAll(/^\s*(?:([\w .-]{1,40}):\s*)?n\s*[=:]\s*(0x[0-9a-f]+|[0-9a-f]*[a-f][0-9a-f]*|\d+)(?:[\s,;]+e\s*[=:]\s*(0x[0-9a-f]+|\d+))?/gim)) {
    const raw = m[2].startsWith("0x") || /[a-f]/i.test(m[2]) ? `0x${m[2].replace(/^0x/i, "")}` : m[2];
    keys.push({ label: label(m[1]), n: BigInt(raw), e: BigInt(m[3] ?? 65537), source: "raw modulus" });
  }
  return { keys, notes };
}

/* ───────────── checks ───────────── */

// ROCA (CVE-2017-15361): Infineon keys have n ≡ 65537^k (mod p) for these small primes.
const ROCA_PRIMES = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167];
const ROCA_SETS = ROCA_PRIMES.map((p) => {
  const s = new Set<number>();
  let x = 1;
  do {
    s.add(x);
    x = (x * 65537) % p;
  } while (x !== 1);
  return s;
});
const isRoca = (n: bigint) => ROCA_PRIMES.every((p, i) => ROCA_SETS[i].has(Number(n % BigInt(p))));

async function analyse(keys: Key[], onStep: (s: string) => void): Promise<Report[]> {
  const reports: Report[] = keys.map((key) => ({ key, checks: [] }));
  for (const r of reports) {
    const { n, e } = r.key;
    const bits = bitLength(n);
    const c = r.checks;
    onStep(`Checking ${r.key.label}`);
    if (r.key.privateKey) c.push({ level: "warn", title: "You pasted a private key", detail: "It never leaves this page, but only public keys are needed here. Don't paste private keys into websites." });
    // size
    if (bits < 1024) c.push({ level: "fail", title: `${bits}-bit modulus is breakable today`, detail: "Keys under 1024 bits can be factored with public tools and a cloud budget." });
    else if (bits < 2048) c.push({ level: "fail", title: `${bits}-bit modulus is below the 2048-bit minimum`, detail: "RSA-1024 is within reach of well-funded attackers and is no longer accepted by browsers or NIST." });
    else c.push({ level: "ok", title: `${bits}-bit modulus`, detail: bits >= 3072 ? "Meets 128-bit classical security." : "Meets the 112-bit classical minimum (NIST deprecates it after 2030)." });
    // exponent
    if (e <= 1n || !(e & 1n)) c.push({ level: "fail", title: `Invalid public exponent e = ${e}` });
    else if (e < 65537n) c.push({ level: "warn", title: `Small public exponent e = ${e}`, detail: "Safe with proper padding (OAEP/PSS), but small exponents enable attacks on textbook or badly padded RSA. 65537 is standard." });
    else c.push({ level: "ok", title: `Public exponent e = ${e}` });
    // structure
    if (isProbablePrime(n)) c.push({ level: "fail", title: "The modulus is prime", detail: "An RSA modulus must be p × q. This one is trivially broken." });
    else {
      const sq = isqrt(n);
      if (sq * sq === n) {
        c.push({ level: "fail", title: "The modulus is a perfect square (p = q)", detail: `p = ${sq}` });
        r.factor = sq;
      }
      const small = trialDivide(n);
      if (small && !r.factor) {
        c.push({ level: "fail", title: `Divisible by ${small}`, detail: "The key has a tiny factor, so the private key is recoverable instantly." });
        r.factor = small;
      } else if (!r.factor) c.push({ level: "ok", title: "No small factors" });
      if (!r.factor) {
        const f = await fermat(n, 100000);
        if (f) {
          r.factor = f;
          c.push({ level: "fail", title: "p and q are too close together", detail: "Fermat's method factored this key in a fraction of a second. The key generator is broken." });
        } else c.push({ level: "ok", title: "p and q are not suspiciously close", detail: "Fermat's method found nothing in 100,000 steps." });
      }
    }
    if (bits >= 512 && isRoca(n)) c.push({ level: "fail", title: "ROCA fingerprint (CVE-2017-15361)", detail: "This key looks like it came from a vulnerable Infineon chip (some TPMs, smart cards, YubiKey 4, Estonian ID cards). Its private key can be computed. Replace it." });
    else c.push({ level: "ok", title: "No ROCA fingerprint" });
    c.push({ level: "info", title: "Not quantum-safe", detail: "Every RSA key, whatever its size, falls to Shor's algorithm on a large quantum computer. Plan a move to ML-KEM / ML-DSA." });
    await new Promise((res) => setTimeout(res, 0));
  }
  // shared primes and duplicates across keys
  onStep("Comparing keys with each other");
  for (let i = 0; i < reports.length; i++)
    for (let j = i + 1; j < reports.length; j++) {
      const a = reports[i], b = reports[j];
      if (a.key.n === b.key.n) {
        a.checks.push({ level: "warn", title: `Same modulus as ${b.key.label}` });
        b.checks.push({ level: "warn", title: `Same modulus as ${a.key.label}` });
        continue;
      }
      const g = gcd(a.key.n, b.key.n);
      if (g > 1n) {
        const d = "Two keys share a prime, so a single gcd computation factors both. This happens when devices generate keys with too little randomness.";
        a.checks.unshift({ level: "fail", title: `Shares a prime factor with ${b.key.label}`, detail: d });
        b.checks.unshift({ level: "fail", title: `Shares a prime factor with ${a.key.label}`, detail: d });
        a.factor ??= g;
        b.factor ??= g;
      }
    }
  return reports;
}

/* ───────────── sample ───────────── */

async function makeSample(): Promise<string> {
  const forge = await getForge();
  const BI = forge.jsbn.BigInteger;
  const pem = (n: bigint, e: bigint) => forge.pki.publicKeyToPem(forge.pki.setRsaPublicKey(new BI(n.toString(16), 16), new BI(e.toString(16), 16)));
  const nextPrime = (x: bigint) => { let y = x | 1n; while (!isProbablePrime(y)) y += 2n; return y; };
  const [p1, q1, shared, q2, q3, p4] = [randomPrime(512), randomPrime(512), randomPrime(512), randomPrime(512), randomPrime(512), randomPrime(512)];
  const close = nextPrime(p4 + 1000000n);
  const tiny = randomPrime(320) * randomPrime(320);
  return [
    "# A healthy 1024-bit key (too short, but otherwise fine)", pem(p1 * q1, 65537n),
    "# Two keys from a device with a bad random number generator: they share a prime", pem(shared * q2, 65537n), pem(shared * q3, 65537n),
    "# p and q generated too close together", pem(p4 * close, 65537n),
    "# A 640-bit key with e = 3", pem(tiny, 3n),
  ].join("\n");
}

/* ───────────── UI ───────────── */

const ICON: Record<Level, React.ReactNode> = {
  ok: <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />,
  warn: <AlertTriangle className="h-4 w-4 shrink-0 text-warn" />,
  fail: <XCircle className="h-4 w-4 shrink-0 text-bad" />,
  info: <Atom className="h-4 w-4 shrink-0 text-accent" />,
};

export default function RsaWeak() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [reports, setReports] = useState<Report[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [err, setErr] = useState("");

  async function run(input = text) {
    setErr("");
    setReports(null);
    setBusy("Reading keys");
    try {
      const { keys, notes } = await parseKeys(input);
      setNotes(notes);
      if (!keys.length) throw new Error("No RSA keys found. Paste PEM certificates or public keys, ssh-rsa lines, or n=… values.");
      setReports(await analyse(keys, setBusy));
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function sample() {
    setBusy("Generating sample keys");
    const s = await makeSample();
    setText(s);
    void run(s);
  }

  const failed = reports?.filter((r) => r.checks.some((c) => c.level === "fail")).length ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Pane
          title="RSA public keys"
          actions={<Button size="sm" variant="ghost" onClick={sample} disabled={!!busy}><Sparkles className="h-3.5 w-3.5" /> Sample with weak keys</Button>}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            placeholder={"Paste one or more:\n• -----BEGIN CERTIFICATE----- …\n• -----BEGIN PUBLIC KEY----- …\n• ssh-rsa AAAA… user@host (e.g. a whole authorized_keys file)\n• n = 0xC3A5…, e = 65537"}
            className="block h-[260px] w-full resize-y bg-transparent p-3.5 font-mono text-[12px] leading-relaxed break-all outline-none placeholder:text-faint sm:h-[340px]"
          />
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2">
            <Button variant="primary" size="sm" onClick={() => run()} disabled={!!busy || !text.trim()}><Play className="h-3.5 w-3.5" /> Test keys</Button>
            {busy && <span className="text-[12px] text-muted">{busy}…</span>}
          </div>
        </Pane>
        <div className="space-y-3">
          <FileDrop onFiles={async (fs) => { const t = (await Promise.all(fs.map((f) => f.text()))).join("\n"); setText(t); void run(t); }} multiple accept=".pem,.crt,.cer,.pub,.key,.txt,*">
            <p className="text-sm font-medium">Drop .pem, .crt or .pub files</p>
            <p className="text-xs text-muted">Read locally, never uploaded.</p>
          </FileDrop>
          <div className="rounded-xl border border-border bg-surface p-4 text-[12.5px] leading-relaxed text-muted shadow-card">
            <p className="mb-1.5 font-semibold text-fg">What gets checked</p>
            <p>• Key size and public exponent</p>
            <p>• Small factors, prime or square moduli</p>
            <p>• p and q too close (Fermat&apos;s method)</p>
            <p>• ROCA, the Infineon chip flaw (CVE-2017-15361)</p>
            <p>• Primes shared between your keys (batch gcd), the flaw that broke thousands of real devices</p>
          </div>
        </div>
      </div>

      {err && <Status kind="error">{err}</Status>}
      {notes.map((n) => <Status key={n} kind="info"><Info className="mr-1 inline h-3.5 w-3.5" />{n}</Status>)}

      {reports && (
        <>
          <div className={clsx("flex items-center gap-3 rounded-xl border p-4", failed ? "border-bad/30 bg-bad/8" : "border-ok/30 bg-ok/8")}>
            {failed ? <ShieldAlert className="h-6 w-6 text-bad" /> : <CheckCircle2 className="h-6 w-6 text-ok" />}
            <div>
              <p className="font-semibold">{failed ? `${failed} of ${reports.length} key${reports.length > 1 ? "s" : ""} failed` : `All ${reports.length} key${reports.length > 1 ? "s" : ""} passed the classical checks`}</p>
              <p className="text-[13px] text-muted">{reports.filter((r) => r.factor).length ? `${reports.filter((r) => r.factor).length} private key(s) can be recovered right now.` : "None of the keys could be factored."} None of them is safe from a future quantum computer.</p>
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {reports.map((r, i) => (
              <Pane key={i} title={<span className="truncate normal-case">{r.key.label}</span>} actions={<span className="text-[11.5px] text-faint tabular-nums">{bitLength(r.key.n)}-bit · {r.key.source}</span>}>
                <ul className="divide-y divide-border">
                  {r.checks.map((c, k) => (
                    <li key={k} className="flex gap-2.5 px-3.5 py-2">
                      <span className="mt-0.5">{ICON[c.level]}</span>
                      <div className="min-w-0">
                        <p className={clsx("text-[13px] font-medium", c.level === "fail" && "text-bad")}>{c.title}</p>
                        {c.detail && <p className="text-[12px] text-muted">{c.detail}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
                {r.factor && (
                  <div className="border-t border-border bg-bad/6 px-3.5 py-2.5 text-[12px]">
                    <p className="font-semibold text-bad">Factored: the private key is recoverable</p>
                    <p className="mt-1 font-mono break-all text-muted">p = {r.factor.toString()}</p>
                    <p className="font-mono break-all text-muted">q = {(r.key.n / r.factor).toString()}</p>
                  </div>
                )}
              </Pane>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
