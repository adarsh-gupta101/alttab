"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, ShieldAlert, Skull, XCircle } from "lucide-react";
import { Pane } from "@/components/ui/kit";

/* Classifies algorithms found in cipher suites, SSH configs, JWT headers, certificates or plain lists by how they
   fare against a large quantum computer: Shor's algorithm breaks RSA, DH and elliptic curves outright; Grover's
   algorithm halves the strength of symmetric ciphers and hashes. */

/* eslint-disable @typescript-eslint/no-explicit-any */

type Status = "safe" | "ok" | "broken" | "legacy";
type Rule = { re: RegExp; name: string; role: string; status: Status; note: string };

const RULES: Rule[] = [
  // post-quantum and hybrids first (they contain "x25519" etc.)
  { re: /x25519[-_]?mlkem768|mlkem768[-_]?x25519|x25519kyber768|secp256r1mlkem768|secp384r1mlkem1024/i, name: "Hybrid X25519 + ML-KEM", role: "Key exchange", status: "safe", note: "Hybrid post-quantum key exchange. The current best practice for TLS." },
  { re: /sntrup761x25519/i, name: "sntrup761 + X25519", role: "Key exchange", status: "safe", note: "OpenSSH's hybrid post-quantum key exchange (default since 9.0)." },
  { re: /ml[-_]?kem[-_]?(512|768|1024)?|kyber/i, name: "ML-KEM (Kyber)", role: "Key exchange", status: "safe", note: "NIST FIPS 203 post-quantum key encapsulation." },
  { re: /ml[-_]?dsa[-_]?(44|65|87)?|dilithium/i, name: "ML-DSA (Dilithium)", role: "Signature", status: "safe", note: "NIST FIPS 204 post-quantum signatures." },
  { re: /slh[-_]?dsa|sphincs/i, name: "SLH-DSA (SPHINCS+)", role: "Signature", status: "safe", note: "NIST FIPS 205 hash-based signatures. Large but conservative." },
  { re: /fn[-_]?dsa|falcon/i, name: "FN-DSA (Falcon)", role: "Signature", status: "safe", note: "Compact lattice signatures (FIPS 206, in progress)." },
  { re: /\b(lms|xmss|hss)\b/i, name: "LMS / XMSS", role: "Signature", status: "safe", note: "Stateful hash-based signatures for firmware signing (NIST SP 800-208)." },
  // public-key crypto broken by Shor
  { re: /\b(rs|ps)(256|384|512)\b|ssh-rsa|rsa-sha2|rsa[-_]?pss|\brsa\b|rsaencryption|with[-_]?rsa|tls_rsa/i, name: "RSA", role: "Signature / key transport", status: "broken", note: "Broken by Shor's algorithm at any key size. Move signatures to ML-DSA and key exchange to ML-KEM." },
  { re: /ecdhe?|x25519|x448|curve25519|curve448|ecdh-sha2/i, name: "ECDH / X25519", role: "Key exchange", status: "broken", note: "Broken by Shor's algorithm. Anything recorded today can be decrypted later: use a hybrid with ML-KEM now." },
  { re: /ecdsa|\bes(256|384|512)\b|nistp(256|384|521)|secp(256|384|521)[rk]1|prime256v1|ecpublickey|\bp-?(256|384|521)\b/i, name: "ECDSA / NIST curves", role: "Signature", status: "broken", note: "Broken by Shor's algorithm. Plan a move to ML-DSA." },
  { re: /ed25519|ed448|eddsa/i, name: "EdDSA (Ed25519)", role: "Signature", status: "broken", note: "Broken by Shor's algorithm, like every elliptic-curve scheme." },
  { re: /\bdhe\b|diffie[-_]hellman|ffdhe|\bdh\b|modp/i, name: "Finite-field Diffie-Hellman", role: "Key exchange", status: "broken", note: "Broken by Shor's algorithm (discrete logarithms)." },
  { re: /\bdsa\b|ssh-dss/i, name: "DSA", role: "Signature", status: "broken", note: "Obsolete classically and broken by Shor's algorithm." },
  // symmetric
  { re: /aes[-_]?256|aes256/i, name: "AES-256", role: "Encryption", status: "safe", note: "Keeps 128-bit strength against Grover's algorithm. The long-term choice." },
  { re: /aes[-_]?192|aes192/i, name: "AES-192", role: "Encryption", status: "safe", note: "Keeps 96-bit strength against Grover's algorithm." },
  { re: /aes[-_]?128|aes128/i, name: "AES-128", role: "Encryption", status: "ok", note: "Grover reduces it to ~64-bit in theory, but the attack can't be parallelised well. NIST still accepts it; prefer AES-256 for data that must stay secret for decades." },
  { re: /chacha20/i, name: "ChaCha20-Poly1305", role: "Encryption", status: "safe", note: "256-bit key: quantum-safe." },
  { re: /3des|des[-_]?ede|\bdes\b|rc4|arcfour|blowfish|\bnull\b|export/i, name: "DES / 3DES / RC4 / NULL", role: "Encryption", status: "legacy", note: "Already broken or deprecated against classical attackers. Remove it." },
  // hashes and MACs
  { re: /sha[-_]?3|sha3|shake(128|256)/i, name: "SHA-3 / SHAKE", role: "Hash", status: "safe", note: "Quantum-safe at 256 bits and above." },
  { re: /sha[-_]?(384|512)|sha(384|512)|\bhs(384|512)\b/i, name: "SHA-384 / SHA-512", role: "Hash / MAC", status: "safe", note: "Quantum-safe." },
  { re: /sha[-_]?256|sha256|\bhs256\b|hmac[-_]?sha2/i, name: "SHA-256 / HMAC-SHA256", role: "Hash / MAC", status: "safe", note: "Quantum-safe: Grover gives ~128-bit preimage resistance, which is ample." },
  { re: /sha[-_]?1\b|sha1|hmac[-_]?sha1|\bmd5\b|md5/i, name: "SHA-1 / MD5", role: "Hash", status: "legacy", note: "Collision attacks exist today. Replace it regardless of quantum computers." },
];

const OIDS: Record<string, string> = {
  "1.2.840.113549.1.1.1": "rsaEncryption", "1.2.840.113549.1.1.11": "sha256WithRSAEncryption", "1.2.840.113549.1.1.12": "sha384WithRSAEncryption", "1.2.840.113549.1.1.13": "sha512WithRSAEncryption", "1.2.840.113549.1.1.5": "sha1WithRSAEncryption", "1.2.840.113549.1.1.10": "RSA-PSS",
  "1.2.840.10045.2.1": "ecPublicKey", "1.2.840.10045.4.3.2": "ecdsa-with-SHA256", "1.2.840.10045.4.3.3": "ecdsa-with-SHA384", "1.2.840.10045.4.3.4": "ecdsa-with-SHA512", "1.2.840.10045.3.1.7": "prime256v1", "1.3.132.0.34": "secp384r1", "1.3.132.0.35": "secp521r1",
  "1.3.101.112": "Ed25519", "1.3.101.113": "Ed448", "1.3.101.110": "X25519",
  "2.16.840.1.101.3.4.3.17": "ML-DSA-44", "2.16.840.1.101.3.4.3.18": "ML-DSA-65", "2.16.840.1.101.3.4.3.19": "ML-DSA-87",
  "2.16.840.1.101.3.4.4.1": "ML-KEM-512", "2.16.840.1.101.3.4.4.2": "ML-KEM-768", "2.16.840.1.101.3.4.4.3": "ML-KEM-1024",
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`2.16.840.1.101.3.4.3.${20 + i}`, "SLH-DSA"])),
};

const EXAMPLES: [string, string][] = [
  ["TLS (nginx)", "ssl_protocols TLSv1.2 TLSv1.3;\nssl_ecdh_curve X25519MLKEM768:X25519:secp384r1;\nssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-SHA;"],
  ["SSH config", "KexAlgorithms mlkem768x25519-sha256,sntrup761x25519-sha512@openssh.com,curve25519-sha256,diffie-hellman-group14-sha256\nHostKeyAlgorithms ssh-ed25519,rsa-sha2-512,ecdsa-sha2-nistp256\nCiphers aes256-gcm@openssh.com,chacha20-poly1305@openssh.com,aes128-ctr\nMACs hmac-sha2-256-etm@openssh.com,hmac-sha1"],
  ["JWT / JOSE", '{"alg":"RS256","typ":"JWT"}\n{"alg":"ES256"}\n{"alg":"HS256"}\n{"alg":"ML-DSA-65"}'],
  ["App inventory", "Payments API: RSA-2048 signatures, AES-256-GCM at rest\nMobile app: ECDSA P-256 tokens, TLS with X25519\nBackups: AES-128-CBC, SHA-1 checksums\nNew service: ML-KEM-768 + ML-DSA-65"],
];

async function certAlgorithms(pem: string): Promise<string[]> {
  const forge: any = await import("node-forge").then((m: any) => m.default ?? m);
  const out: string[] = [];
  for (const m of pem.matchAll(/-----BEGIN [A-Z ]+-----([\s\S]*?)-----END [A-Z ]+-----/g)) {
    const der = forge.util.decode64(m[1].replace(/\s+/g, ""));
    const walk = (node: any) => {
      if (node.type === forge.asn1.Type.OID) {
        const oid = forge.asn1.derToOid(node.value);
        if (OIDS[oid]) out.push(OIDS[oid]);
      }
      if (Array.isArray(node.value)) node.value.forEach(walk);
    };
    walk(forge.asn1.fromDer(der));
  }
  return out;
}

type Hit = Rule & { found: string[] };

function classify(tokens: string[]): Hit[] {
  const hits = new Map<string, Hit>();
  for (const t of tokens) {
    // a cipher suite like ECDHE-RSA-AES128-GCM-SHA256 holds several algorithms: test each part, and the whole for hybrids
    const parts = [t, ...t.split(/[-_]+(?=[A-Za-z])/)];
    const matched = new Set<string>();
    for (const p of parts) {
      for (const r of RULES) {
        if (!r.re.test(p) || matched.has(r.name)) continue;
        // a hybrid token also contains "x25519"/"kyber": don't double count the classical half
        if (r.status === "broken" && [...matched].some((n) => n.includes("Hybrid") || n.includes("sntrup"))) continue;
        matched.add(r.name);
        const h = hits.get(r.name) ?? { ...r, found: [] };
        if (!h.found.includes(t)) h.found.push(t);
        hits.set(r.name, h);
        break;
      }
    }
  }
  const order: Status[] = ["broken", "legacy", "ok", "safe"];
  return [...hits.values()].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
}

const META: Record<Status, { label: string; cls: string; Icon: typeof XCircle }> = {
  broken: { label: "Broken by quantum", cls: "text-bad bg-bad/10 border-bad/30", Icon: XCircle },
  legacy: { label: "Already weak today", cls: "text-bad bg-bad/10 border-bad/30", Icon: Skull },
  ok: { label: "Weakened, acceptable", cls: "text-warn bg-warn/10 border-warn/30", Icon: AlertTriangle },
  safe: { label: "Quantum-safe", cls: "text-ok bg-ok/10 border-ok/30", Icon: CheckCircle2 },
};

export default function PqCheck() {
  const [text, setText] = useState(EXAMPLES[0][1]);
  const [certAlgs, setCertAlgs] = useState<string[]>([]);
  const [certErr, setCertErr] = useState("");

  useEffect(() => {
    setCertErr("");
    if (!/-----BEGIN/.test(text)) return setCertAlgs([]);
    certAlgorithms(text).then(setCertAlgs).catch((e) => { setCertAlgs([]); setCertErr(`Couldn't parse the PEM: ${e.message}`); });
  }, [text]);

  const hits = useMemo(() => {
    const plain = text.replace(/-----BEGIN [\s\S]*?-----END [A-Z ]+-----/g, " ");
    const tokens = [...(plain.match(/[A-Za-z0-9@._+-]+/g) ?? []), ...certAlgs].map((t) => t.replace(/@openssh\.com$/i, ""));
    return classify(tokens);
  }, [text, certAlgs]);

  const count = (s: Status[]) => hits.filter((h) => s.includes(h.status)).length;
  const bad = count(["broken", "legacy"]);
  const ready = hits.some((h) => h.status === "safe" && /ML-KEM|Hybrid|sntrup/.test(h.name));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[12px] font-medium text-muted">Examples</span>
        {EXAMPLES.map(([k, v]) => (
          <button key={k} onClick={() => setText(v)} className={clsx("rounded-full border px-2.5 py-0.5 text-[12px] transition", text === v ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:border-border-strong hover:text-fg")}>{k}</button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Pane title="Config, cipher list, JWT header or certificate">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            placeholder="Paste an nginx/Apache/HAProxy TLS config, sshd_config, a cipher suite list, JWT headers, a PEM certificate, or just a list of algorithms."
            className="block h-[240px] w-full resize-y bg-transparent p-3.5 font-mono text-[12.5px] leading-relaxed outline-none placeholder:text-faint lg:h-[440px]"
          />
          {certErr && <p className="border-t border-border px-3 py-2 text-[12px] text-bad">{certErr}</p>}
          {certAlgs.length > 0 && <p className="border-t border-border px-3 py-2 text-[12px] text-muted">From the certificate: {[...new Set(certAlgs)].join(", ")}</p>}
        </Pane>

        <div className="space-y-3">
          {hits.length ? (
            <>
              <div className={clsx("flex items-start gap-3 rounded-xl border p-4", bad ? "border-bad/30 bg-bad/8" : "border-ok/30 bg-ok/8")}>
                {bad ? <ShieldAlert className="h-6 w-6 shrink-0 text-bad" /> : <CheckCircle2 className="h-6 w-6 shrink-0 text-ok" />}
                <div>
                  <p className="font-semibold">{bad ? `${bad} of ${hits.length} algorithm families need replacing` : "Everything found is quantum-safe"}</p>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {ready ? "Post-quantum key exchange is enabled, which protects recorded traffic. " : bad ? "No post-quantum key exchange found: traffic recorded today could be decrypted later. " : ""}
                    {hits.some((h) => h.status === "broken" && h.role.includes("Signature")) ? "Signatures stay classical for now; that's expected until ML-DSA certificates are widely supported." : ""}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(Object.keys(META) as Status[]).map((s) => (
                  <div key={s} className={clsx("rounded-xl border px-3 py-2", META[s].cls)}>
                    <div className="text-xl font-bold tabular-nums">{count([s])}</div>
                    <div className="text-[11.5px] font-medium">{META[s].label}</div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                {hits.map((h) => {
                  const M = META[h.status];
                  return (
                    <div key={h.name} className="rounded-xl border border-border bg-surface p-3 shadow-card">
                      <div className="flex flex-wrap items-center gap-2">
                        <M.Icon className={clsx("h-4 w-4", M.cls.split(" ")[0])} />
                        <span className="font-semibold">{h.name}</span>
                        <span className="text-[11.5px] text-faint">{h.role}</span>
                        <span className={clsx("ml-auto rounded-md border px-1.5 py-0.5 text-[11px] font-medium", M.cls)}>{M.label}</span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-muted">{h.note}</p>
                      <p className="mt-1 truncate font-mono text-[11.5px] text-faint" title={h.found.join(", ")}>found: {h.found.slice(0, 4).join(", ")}{h.found.length > 4 ? ` +${h.found.length - 4}` : ""}</p>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="grid h-full min-h-[200px] place-items-center rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">No algorithms recognised yet. Try one of the examples.</div>
          )}
        </div>
      </div>
    </div>
  );
}
