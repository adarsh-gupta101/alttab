"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import type { ToolProps } from "..";
import { bytesToBase64 } from "@/lib/bytes";
import { Button, CopyButton, DownloadButton, Pane, Segmented, Select, Status, TextInput } from "@/components/ui/kit";

const pem = (label: string, der: ArrayBuffer) => `-----BEGIN ${label}-----\n${bytesToBase64(new Uint8Array(der)).match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----\n`;
const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "==".slice((s.length + 2) % 4 || 2)), (c) => c.charCodeAt(0));

function sshString(b: Uint8Array) {
  const out = new Uint8Array(4 + b.length);
  new DataView(out.buffer).setUint32(0, b.length);
  out.set(b, 4);
  return out;
}
const enc = new TextEncoder();
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const mpint = (b: Uint8Array) => sshString(b[0] & 0x80 ? cat(new Uint8Array([0]), b) : b);

async function fingerprint(blob: Uint8Array) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", blob as BufferSource));
  return "SHA256:" + bytesToBase64(h).replace(/=+$/, "");
}

/** Build an unencrypted openssh-key-v1 private key for Ed25519. */
function opensshEd25519(pub: Uint8Array, seed: Uint8Array, comment: string) {
  const type = enc.encode("ssh-ed25519");
  const pubBlob = cat(sshString(type), sshString(pub));
  const check = crypto.getRandomValues(new Uint8Array(4));
  let priv = cat(check, check, sshString(type), sshString(pub), sshString(cat(seed, pub)), sshString(enc.encode(comment)));
  const pad = (8 - (priv.length % 8)) % 8;
  priv = cat(priv, Uint8Array.from({ length: pad }, (_, i) => i + 1));
  const body = cat(enc.encode("openssh-key-v1\0"), sshString(enc.encode("none")), sshString(enc.encode("none")), sshString(new Uint8Array()), new Uint8Array([0, 0, 0, 1]), sshString(pubBlob), sshString(priv));
  return { text: `-----BEGIN OPENSSH PRIVATE KEY-----\n${bytesToBase64(body).match(/.{1,70}/g)!.join("\n")}\n-----END OPENSSH PRIVATE KEY-----\n`, pubBlob };
}

interface Out { priv: string; pub: string; ssh?: string; fp?: string; jwk?: string; name: string }

export default function Keys({ preset }: ToolProps) {
  const ssh = preset?.kind === "ssh";
  const [alg, setAlg] = useState<"ed25519" | "rsa">(ssh ? "ed25519" : "rsa");
  const [bits, setBits] = useState(ssh ? 4096 : 2048);
  const [use, setUse] = useState<"sign" | "encrypt">("sign");
  const [comment, setComment] = useState("you@laptop");
  const [out, setOut] = useState<Out | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function gen() {
    setErr("");
    setBusy(true);
    try {
      if (alg === "ed25519") {
        const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
        const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
        const pub = b64url(jwk.x!);
        const seed = b64url(jwk.d!);
        const { text, pubBlob } = opensshEd25519(pub, seed, comment);
        setOut({ name: "id_ed25519", priv: ssh ? text : pem("PRIVATE KEY", await crypto.subtle.exportKey("pkcs8", kp.privateKey)), pub: pem("PUBLIC KEY", await crypto.subtle.exportKey("spki", kp.publicKey)), ssh: `ssh-ed25519 ${bytesToBase64(pubBlob)} ${comment}`, fp: await fingerprint(pubBlob), jwk: JSON.stringify({ ...jwk, d: undefined }, null, 2) });
      } else {
        const params = use === "sign" ? { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } : { name: "RSA-OAEP", hash: "SHA-256" };
        const kp = (await crypto.subtle.generateKey({ ...params, modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]) }, true, use === "sign" ? ["sign", "verify"] : ["encrypt", "decrypt"])) as CryptoKeyPair;
        const jwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
        const blob = cat(sshString(enc.encode("ssh-rsa")), mpint(b64url(jwk.e!)), mpint(b64url(jwk.n!)));
        setOut({ name: ssh ? "id_rsa" : "private", priv: pem("PRIVATE KEY", await crypto.subtle.exportKey("pkcs8", kp.privateKey)), pub: pem("PUBLIC KEY", await crypto.subtle.exportKey("spki", kp.publicKey)), ssh: `ssh-rsa ${bytesToBase64(blob)} ${comment}`, fp: await fingerprint(blob), jwk: JSON.stringify(jwk, null, 2) });
      }
    } catch (e) {
      setErr(alg === "ed25519" ? `This browser can't generate Ed25519 keys (${(e as Error).message}). Use RSA, or a current Chrome/Firefox/Safari.` : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 shadow-card">
        <Segmented value={alg} onChange={setAlg} options={[["ed25519", "Ed25519"], ["rsa", "RSA"]]} />
        {alg === "rsa" && <Select label="Bits" value={bits} onChange={setBits} options={[[2048, "2048"], [3072, "3072"], [4096, "4096"]]} />}
        {alg === "rsa" && !ssh && <Select label="Usage" value={use} onChange={setUse} options={[["sign", "Signing (RS256)"], ["encrypt", "Encryption (RSA-OAEP)"]]} />}
        {ssh && <label className="flex items-center gap-2 text-[12px] text-muted">Comment <TextInput value={comment} onChange={(e) => setComment(e.target.value)} className="w-40" /></label>}
        <Button variant="primary" onClick={gen} disabled={busy}><KeyRound className="h-4 w-4" /> {busy ? "Generating…" : "Generate key pair"}</Button>
      </div>
      {err && <Status kind="error">{err}</Status>}
      {out && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Pane title={ssh ? `${out.name} (private, keep secret)` : "Private key (PKCS#8 PEM)"} actions={<><CopyButton text={out.priv} /><DownloadButton data={out.priv} filename={ssh ? out.name : "private.pem"} /></>}><pre className="max-h-[420px] overflow-auto p-3.5 font-mono text-[11.5px] break-all whitespace-pre-wrap">{out.priv}</pre></Pane>
          <div className="space-y-3">
            {ssh ? (
              <Pane title={`${out.name}.pub`} actions={<><CopyButton text={out.ssh!} /><DownloadButton data={out.ssh! + "\n"} filename={`${out.name}.pub`} /></>}><p className="p-3.5 font-mono text-[11.5px] break-all">{out.ssh}</p></Pane>
            ) : (
              <Pane title="Public key (SPKI PEM)" actions={<><CopyButton text={out.pub} /><DownloadButton data={out.pub} filename="public.pem" /></>}><pre className="p-3.5 font-mono text-[11.5px] break-all whitespace-pre-wrap">{out.pub}</pre></Pane>
            )}
            <Pane title="Fingerprint"><p className="p-3.5 font-mono text-[12px] break-all">{out.fp}</p></Pane>
            {!ssh && <Pane title="OpenSSH public key" actions={<CopyButton text={out.ssh!} />}><p className="p-3.5 font-mono text-[11px] break-all">{out.ssh}</p></Pane>}
            {!ssh && out.jwk && <Pane title="Public JWK" actions={<CopyButton text={out.jwk} />}><pre className="max-h-48 overflow-auto p-3.5 font-mono text-[11px]">{out.jwk}</pre></Pane>}
            {ssh && <Status kind="info">Save as ~/.ssh/{out.name} with chmod 600 and add the .pub to the server&apos;s ~/.ssh/authorized_keys or your Git host. This key has no passphrase; add one with <code>ssh-keygen -p -f ~/.ssh/{out.name}</code>.</Status>}
          </div>
        </div>
      )}
      <p className="text-xs text-faint">Keys are generated with the Web Crypto API on your device. Nothing is sent anywhere.</p>
    </div>
  );
}
