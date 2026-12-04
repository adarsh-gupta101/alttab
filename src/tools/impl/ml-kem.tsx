"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowRight, Check, KeyRound, Lock, RefreshCw, Send, Unlock, X, Zap } from "lucide-react";
import { Button, CopyButton, Pane, Segmented, Toggle } from "@/components/ui/kit";
import { bytesToBase64, bytesToHex } from "@/lib/bytes";

/* ML-KEM (FIPS 203, formerly CRYSTALS-Kyber) via @noble/post-quantum: real keys, real encapsulation. */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Level = "512" | "768" | "1024";
let libP: Promise<any> | null = null;
const lib = () => (libP ??= import("@noble/post-quantum/ml-kem.js"));
const kem = async (l: Level) => (await lib())[`ml_kem${l}`];

const COMPARE: [string, number, number, string][] = [
  ["X25519 (classical)", 32, 32, "Broken by Shor"],
  ["RSA-2048 (classical)", 256, 256, "Broken by Shor"],
  ["ML-KEM-512", 800, 768, "≈ AES-128"],
  ["ML-KEM-768", 1184, 1088, "≈ AES-192 (recommended)"],
  ["ML-KEM-1024", 1568, 1568, "≈ AES-256"],
];

const short = (b?: Uint8Array) => (b ? `${bytesToHex(b.subarray(0, 12))}…${bytesToHex(b.subarray(-6))}` : "");

async function aes(key: Uint8Array, data: Uint8Array, iv: Uint8Array, decrypt = false) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, "AES-GCM", false, [decrypt ? "decrypt" : "encrypt"]);
  return new Uint8Array(await (decrypt ? crypto.subtle.decrypt : crypto.subtle.encrypt).call(crypto.subtle, { name: "AES-GCM", iv: iv as BufferSource }, k, data as BufferSource));
}

export default function MlKem() {
  const [level, setLevel] = useState<Level>("768");
  const [keys, setKeys] = useState<{ publicKey: Uint8Array; secretKey: Uint8Array } | null>(null);
  const [enc, setEnc] = useState<{ cipherText: Uint8Array; sharedSecret: Uint8Array } | null>(null);
  const [aliceSecret, setAliceSecret] = useState<Uint8Array | null>(null);
  const [tamper, setTamper] = useState(false);
  const [msg, setMsg] = useState("Meet me at the quantum-safe café ☕");
  const [box, setBox] = useState<{ iv: Uint8Array; ct: Uint8Array; out: string; ok: boolean } | null>(null);
  const [bench, setBench] = useState<{ keygen: number; enc: number; dec: number } | null>(null);
  const [fmt, setFmt] = useState<"hex" | "b64">("hex");
  const show = (b: Uint8Array) => (fmt === "hex" ? bytesToHex(b) : bytesToBase64(b));

  async function keygen(l = level) {
    const k = await kem(l);
    setKeys(k.keygen());
    setEnc(null);
    setAliceSecret(null);
    setBox(null);
  }
  useEffect(() => { void keygen(level); setBench(null); }, [level]); // eslint-disable-line react-hooks/exhaustive-deps

  async function encapsulate() {
    if (!keys) return;
    const k = await kem(level);
    setEnc(k.encapsulate(keys.publicKey));
    setAliceSecret(null);
    setBox(null);
  }
  async function decapsulate() {
    if (!keys || !enc) return;
    const k = await kem(level);
    const ct = enc.cipherText.slice();
    if (tamper) ct[0] ^= 1;
    const ss = k.decapsulate(ct, keys.secretKey);
    setAliceSecret(ss);
    // Bob encrypts with his copy of the secret; Alice decrypts with hers
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await aes(enc.sharedSecret, new TextEncoder().encode(msg), iv);
    try {
      const opened = await aes(ss, sealed, iv, true);
      setBox({ iv, ct: sealed, out: new TextDecoder().decode(opened), ok: true });
    } catch {
      setBox({ iv, ct: sealed, out: "Decryption failed: the shared secrets don't match.", ok: false });
    }
  }
  async function runBench() {
    const k = await kem(level);
    const time = (fn: () => void) => { const n = 40, t = performance.now(); for (let i = 0; i < n; i++) fn(); return n / ((performance.now() - t) / 1000); };
    const kp = k.keygen();
    const e = k.encapsulate(kp.publicKey);
    setBench({ keygen: time(() => k.keygen()), enc: time(() => k.encapsulate(kp.publicKey)), dec: time(() => k.decapsulate(e.cipherText, kp.secretKey)) });
  }

  const match = aliceSecret && enc && bytesToHex(aliceSecret) === bytesToHex(enc.sharedSecret);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={level} onChange={setLevel} options={[["512", "ML-KEM-512"], ["768", "ML-KEM-768"], ["1024", "ML-KEM-1024"]]} />
        <Segmented size="sm" value={fmt} onChange={setFmt} options={[["hex", "Hex"], ["b64", "Base64"]]} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Alice */}
        <Pane title={<span className="flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" /> Alice · creates a key pair</span>} actions={<Button size="sm" variant="ghost" onClick={() => keygen()}><RefreshCw className="h-3.5 w-3.5" /> New keys</Button>}>
          <div className="space-y-3 p-4">
            {keys && (
              <>
                <Field label="Public key (send this to Bob)" bytes={keys.publicKey} text={show(keys.publicKey)} />
                <Field label="Secret key (stays with Alice)" bytes={keys.secretKey} text={show(keys.secretKey)} secret />
              </>
            )}
          </div>
        </Pane>

        {/* Bob */}
        <Pane title={<span className="flex items-center gap-1.5"><Send className="h-3.5 w-3.5" /> Bob · encapsulates a shared secret</span>}>
          <div className="space-y-3 p-4">
            <Button variant="primary" onClick={encapsulate} disabled={!keys}><Lock className="h-4 w-4" /> Encapsulate with Alice&apos;s public key</Button>
            {enc ? (
              <>
                <Field label="Ciphertext (sent back to Alice)" bytes={enc.cipherText} text={show(enc.cipherText)} />
                <Field label="Bob's shared secret" bytes={enc.sharedSecret} text={bytesToHex(enc.sharedSecret)} highlight />
              </>
            ) : (
              <p className="text-[13px] text-muted">Bob uses Alice&apos;s public key to create a random 32-byte secret and a ciphertext that only Alice&apos;s secret key can open.</p>
            )}
          </div>
        </Pane>
      </div>

      {enc && (
        <Pane title={<span className="flex items-center gap-1.5"><Unlock className="h-3.5 w-3.5" /> Alice · decapsulates</span>}>
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={decapsulate}><ArrowDown className="h-4 w-4" /> Decapsulate the ciphertext</Button>
              <Toggle checked={tamper} onChange={(v) => { setTamper(v); setAliceSecret(null); setBox(null); }} label="Flip one bit of the ciphertext in transit" />
            </div>
            {aliceSecret && (
              <div style={{ animation: "alt-pop .35s ease-out" }} className="space-y-3">
                <Field label="Alice's shared secret" bytes={aliceSecret} text={bytesToHex(aliceSecret)} highlight />
                <div className={clsx("flex items-center gap-2 rounded-lg border p-3 text-[13.5px]", match ? "border-ok/30 bg-ok/8 text-ok" : "border-bad/30 bg-bad/8 text-bad")}>
                  {match ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                  {match ? "Both sides now hold the same 256-bit secret, and an eavesdropper (even with a quantum computer) can't compute it." : "The secrets differ. ML-KEM's implicit rejection returns a pseudorandom secret for a tampered ciphertext instead of an error, so attackers learn nothing."}
                </div>
                <div>
                  <label className="mb-1 block text-[12px] text-muted">Bob encrypts a message with AES-256-GCM using the shared secret</label>
                  <div className="flex gap-2"><input value={msg} onChange={(e) => setMsg(e.target.value)} className="h-8.5 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-[13px] outline-none focus:border-accent" /><Button onClick={decapsulate}>Re-send</Button></div>
                  {box && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                      <div className="rounded-lg bg-surface-2 p-2.5 font-mono text-[11.5px] break-all text-muted">{short(box.ct)}</div>
                      <ArrowRight className="mx-auto hidden h-4 w-4 text-faint sm:block" />
                      <div className={clsx("rounded-lg p-2.5 text-[13px]", box.ok ? "bg-ok/10 text-fg" : "bg-bad/10 text-bad")}>{box.out}</div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </Pane>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Sizes compared (bytes)">
          <table className="w-full text-[13px]">
            <thead><tr className="border-b border-border text-left text-[11px] font-semibold tracking-wide text-faint uppercase"><th className="px-4 py-2">Scheme</th><th className="px-4 py-2 text-right">Public key</th><th className="px-4 py-2 text-right">Ciphertext</th><th className="px-4 py-2">Security</th></tr></thead>
            <tbody>
              {COMPARE.map(([n, pk, ct, s]) => (
                <tr key={n} className={clsx("border-b border-border last:border-0", n === `ML-KEM-${level}` && "bg-accent-soft/60")}>
                  <td className="px-4 py-1.5">{n}</td><td className="px-4 py-1.5 text-right tabular-nums">{pk.toLocaleString()}</td><td className="px-4 py-1.5 text-right tabular-nums">{ct.toLocaleString()}</td><td className={clsx("px-4 py-1.5 text-[12px]", s.includes("Shor") ? "text-bad" : "text-muted")}>{s}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
        <Pane title="Speed in your browser" actions={<Button size="sm" variant="ghost" onClick={runBench}><Zap className="h-3.5 w-3.5" /> Run benchmark</Button>}>
          <div className="p-4">
            {bench ? (
              <div className="grid grid-cols-3 gap-2">
                {([["Key gen", bench.keygen], ["Encapsulate", bench.enc], ["Decapsulate", bench.dec]] as [string, number][]).map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-border bg-surface-2 p-3 text-center"><div className="text-xl font-bold tabular-nums">{Math.round(v).toLocaleString()}</div><div className="text-[11.5px] text-muted">{k} / s</div></div>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-muted">ML-KEM is fast, often faster than X25519 and far faster than RSA. Its cost is size: about 1 KB more per handshake. Pure JavaScript here; native code is roughly 10× faster.</p>
            )}
          </div>
        </Pane>
      </div>
      <p className="text-xs text-faint">Real ML-KEM (NIST FIPS 203) from the audited @noble/post-quantum library, running entirely in your browser. Keys are generated locally and never leave this page.</p>
    </div>
  );
}

function Field({ label, bytes, text, secret, highlight }: { label: string; bytes: Uint8Array; text: string; secret?: boolean; highlight?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
        <span className={clsx("font-medium", secret ? "text-warn" : "text-muted")}>{label}</span>
        <span className="flex items-center gap-1.5"><span className="text-faint tabular-nums">{bytes.length.toLocaleString()} B</span><CopyButton text={text} label="" /></span>
      </div>
      <button onClick={() => setOpen(!open)} className={clsx("w-full rounded-lg p-2.5 text-left font-mono text-[11.5px] break-all transition", highlight ? "bg-accent-soft text-fg" : "bg-surface-2 text-muted hover:text-fg", open ? "block" : "line-clamp-2")} title={open ? "Collapse" : "Show all"}>
        {text}
      </button>
    </div>
  );
}
