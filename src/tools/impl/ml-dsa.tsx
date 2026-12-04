"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Check, FileSignature, KeyRound, RefreshCw, ShieldCheck, X } from "lucide-react";
import { Button, CopyButton, Pane, Segmented, Status } from "@/components/ui/kit";
import { base64ToBytes, bytesToBase64, bytesToHex } from "@/lib/bytes";

/* ML-DSA (FIPS 204, formerly CRYSTALS-Dilithium) via @noble/post-quantum. */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Level = "44" | "65" | "87";
let libP: Promise<any> | null = null;
const dsa = async (l: Level) => (await (libP ??= import("@noble/post-quantum/ml-dsa.js")))[`ml_dsa${l}`];

const SIZES: [string, number, number, string][] = [
  ["Ed25519 (classical)", 32, 64, "Broken by Shor"],
  ["ECDSA P-256 (classical)", 64, 64, "Broken by Shor"],
  ["RSA-2048 (classical)", 256, 256, "Broken by Shor"],
  ["ML-DSA-44", 1312, 2420, "≈ AES-128"],
  ["ML-DSA-65", 1952, 3309, "≈ AES-192 (recommended)"],
  ["ML-DSA-87", 2592, 4627, "≈ AES-256"],
];

type Enc = "hex" | "b64";
const encode = (b: Uint8Array, e: Enc) => (e === "hex" ? bytesToHex(b) : bytesToBase64(b));
const decode = (s: string, e: Enc) => {
  const t = s.trim();
  if (e === "b64") return base64ToBytes(t);
  const h = t.replace(/[\s:]/g, "");
  if (!/^([0-9a-f]{2})*$/i.test(h)) throw new Error("Not valid hex.");
  return Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
};

export default function MlDsa() {
  const [level, setLevel] = useState<Level>("65");
  const [enc, setEnc] = useState<Enc>("b64");
  const [pk, setPk] = useState("");
  const [sk, setSk] = useState("");
  const [msg, setMsg] = useState("Release v2.4.0 · sha256:9f2c…e81a");
  const [sig, setSig] = useState("");
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; ms: number } | null>(null);
  const [err, setErr] = useState("");
  const [signMs, setSignMs] = useState(0);

  async function keygen(l = level, e = enc) {
    const d = await dsa(l);
    const k = d.keygen();
    setPk(encode(k.publicKey, e));
    setSk(encode(k.secretKey, e));
    setSig("");
    setResult(null);
    setVerifyMsg(null);
    setErr("");
  }
  useEffect(() => { void keygen(level, enc); }, [level]); // eslint-disable-line react-hooks/exhaustive-deps

  function switchEnc(e: Enc) {
    try {
      const conv = (s: string) => (s ? encode(decode(s, enc), e) : s);
      setPk(conv(pk)); setSk(conv(sk)); setSig(conv(sig));
      setEnc(e);
    } catch (x) { setErr((x as Error).message); }
  }

  async function sign() {
    setErr(""); setResult(null);
    try {
      const d = await dsa(level);
      const t = performance.now();
      const s = d.sign(new TextEncoder().encode(msg), decode(sk, enc));
      setSignMs(performance.now() - t);
      setSig(encode(s, enc));
      setVerifyMsg(msg);
    } catch (x) { setErr(`Signing failed: ${(x as Error).message}`); }
  }
  async function verify() {
    setErr("");
    try {
      const d = await dsa(level);
      const t = performance.now();
      const ok = d.verify(decode(sig, enc), new TextEncoder().encode(verifyMsg ?? msg), decode(pk, enc));
      setResult({ ok, ms: performance.now() - t });
    } catch (x) { setResult({ ok: false, ms: 0 }); setErr(`Couldn't verify: ${(x as Error).message}`); }
  }
  useEffect(() => { if (sig && verifyMsg !== null) void verify(); }, [verifyMsg, sig, pk]); // eslint-disable-line react-hooks/exhaustive-deps

  const sigBytes = useMemo(() => { try { return sig ? decode(sig, enc).length : 0; } catch { return 0; } }, [sig, enc]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={level} onChange={setLevel} options={[["44", "ML-DSA-44"], ["65", "ML-DSA-65"], ["87", "ML-DSA-87"]]} />
        <Segmented size="sm" value={enc} onChange={switchEnc} options={[["b64", "Base64"], ["hex", "Hex"]]} />
      </div>

      <Pane title={<span className="flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" /> Key pair</span>} actions={<Button size="sm" variant="ghost" onClick={() => keygen()}><RefreshCw className="h-3.5 w-3.5" /> Generate</Button>}>
        <div className="grid gap-3 p-4 lg:grid-cols-2">
          <KeyBox label="Public key" value={pk} onChange={setPk} />
          <KeyBox label="Secret key" value={sk} onChange={setSk} secret />
        </div>
      </Pane>

      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title={<span className="flex items-center gap-1.5"><FileSignature className="h-3.5 w-3.5" /> Sign</span>}>
          <div className="space-y-3 p-4">
            <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} className="block w-full resize-y rounded-lg border border-border bg-surface p-3 text-[13px] outline-none focus:border-accent" />
            <Button variant="primary" onClick={sign}><FileSignature className="h-4 w-4" /> Sign message</Button>
            {sig && (
              <div style={{ animation: "alt-pop .3s ease-out" }}>
                <div className="mb-1 flex justify-between text-[12px] text-muted"><span>Signature · {sigBytes.toLocaleString()} bytes · {signMs.toFixed(1)} ms</span><CopyButton text={sig} label="" /></div>
                <textarea value={sig} onChange={(e) => { setSig(e.target.value); }} rows={4} spellCheck={false} className="block w-full resize-y rounded-lg bg-surface-2 p-2.5 font-mono text-[11px] break-all text-muted outline-none" />
              </div>
            )}
          </div>
        </Pane>

        <Pane title={<span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Verify</span>}>
          <div className="space-y-3 p-4">
            {sig ? (
              <>
                <label className="block text-[12px] text-muted">Message as received (edit it to simulate tampering)</label>
                <textarea value={verifyMsg ?? ""} onChange={(e) => setVerifyMsg(e.target.value)} rows={3} className="block w-full resize-y rounded-lg border border-border bg-surface p-3 text-[13px] outline-none focus:border-accent" />
                {result && (
                  <div className={clsx("flex items-center gap-2 rounded-lg border p-3 text-[13.5px] font-medium", result.ok ? "border-ok/30 bg-ok/8 text-ok" : "border-bad/30 bg-bad/8 text-bad")} style={{ animation: "alt-pop .3s ease-out" }}>
                    {result.ok ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                    {result.ok ? `Valid signature (checked in ${result.ms.toFixed(1)} ms)` : "Invalid: the message, signature or public key was changed"}
                  </div>
                )}
                <Button onClick={verify}>Verify again</Button>
              </>
            ) : (
              <p className="text-[13px] text-muted">Sign a message first. You can then edit the received message, the signature or the public key to see verification fail.</p>
            )}
          </div>
        </Pane>
      </div>
      {err && <Status kind="error">{err}</Status>}

      <Pane title="Key and signature sizes (bytes)">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-[13px]">
            <thead><tr className="border-b border-border text-left text-[11px] font-semibold tracking-wide text-faint uppercase"><th className="px-4 py-2">Scheme</th><th className="px-4 py-2 text-right">Public key</th><th className="px-4 py-2 text-right">Signature</th><th className="px-4 py-2">Security</th></tr></thead>
            <tbody>
              {SIZES.map(([n, p, s, sec]) => (
                <tr key={n} className={clsx("border-b border-border last:border-0", n === `ML-DSA-${level}` && "bg-accent-soft/60")}>
                  <td className="px-4 py-1.5">{n}</td><td className="px-4 py-1.5 text-right tabular-nums">{p.toLocaleString()}</td><td className="px-4 py-1.5 text-right tabular-nums">{s.toLocaleString()}</td><td className={clsx("px-4 py-1.5 text-[12px]", sec.includes("Shor") ? "text-bad" : "text-muted")}>{sec}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border px-4 py-2 text-[11.5px] text-faint">Signatures are ~50× bigger than Ed25519, which is the main cost of moving certificates and code signing to post-quantum.</p>
      </Pane>
      <p className="text-xs text-faint">Real ML-DSA (NIST FIPS 204, hedged signing) from the audited @noble/post-quantum library. Everything runs locally in your browser.</p>
    </div>
  );
}

function KeyBox({ label, value, onChange, secret }: { label: string; value: string; onChange: (v: string) => void; secret?: boolean }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[12px]"><span className={clsx("font-medium", secret ? "text-warn" : "text-muted")}>{label}{secret && " (keep private)"}</span><CopyButton text={value} label="" /></div>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={4} spellCheck={false} className="block w-full resize-y rounded-lg bg-surface-2 p-2.5 font-mono text-[11px] break-all text-muted outline-none focus:text-fg" />
    </div>
  );
}
