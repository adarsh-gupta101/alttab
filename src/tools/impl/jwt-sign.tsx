"use client";

import { useEffect, useState } from "react";
import type { ToolProps } from "..";
import { parseJson } from "@/lib/json";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, Pane, Select, Status, TextArea, Toggle } from "@/components/ui/kit";

type Alg = "HS256" | "HS384" | "HS512" | "RS256" | "RS384" | "RS512" | "PS256" | "ES256" | "ES384" | "EdDSA";
const ALGS: Alg[] = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "ES256", "ES384", "EdDSA"];

function Sign() {
  const [alg, setAlg] = useState<Alg>("HS256");
  const now = Math.floor(Date.now() / 1000);
  const [payload, setPayload] = usePref("jwt:payload", JSON.stringify({ sub: "user_123", name: "Ada Lovelace", role: "admin", iat: now, exp: now + 3600 }, null, 2));
  const [secret, setSecret] = usePref("jwt:secret", "change-me-to-a-long-random-secret-of-32-bytes");
  const [b64secret, setB64] = useState(false);
  const [kid, setKid] = useState("");
  const [privatePem, setPrivatePem] = useState("");
  const [publicPem, setPublicPem] = useState("");
  const [token, setToken] = useState("");
  const [err, setErr] = useState("");
  const hmac = alg.startsWith("HS");

  useEffect(() => {
    let c = false;
    (async () => {
      setErr("");
      try {
        const jose = await import("jose");
        const claims = parseJson(payload) as Record<string, unknown>;
        let key: Uint8Array | CryptoKey;
        if (hmac) key = b64secret ? Uint8Array.from(atob(secret), (ch) => ch.charCodeAt(0)) : new TextEncoder().encode(secret);
        else {
          if (!privatePem.trim()) {
            setToken("");
            return;
          }
          key = await jose.importPKCS8(privatePem, alg);
        }
        const t = await new jose.SignJWT(claims).setProtectedHeader({ alg, typ: "JWT", ...(kid ? { kid } : {}) }).sign(key);
        if (!c) setToken(t);
      } catch (e) {
        if (!c) {
          setErr((e as Error).message);
          setToken("");
        }
      }
    })();
    return () => {
      c = true;
    };
  }, [alg, payload, secret, b64secret, kid, privatePem, hmac]);

  async function genKeys() {
    const jose = await import("jose");
    const { privateKey, publicKey } = await jose.generateKeyPair(alg, { extractable: true, ...(alg === "EdDSA" ? { crv: "Ed25519" } : {}) });
    setPrivatePem(await jose.exportPKCS8(privateKey));
    setPublicPem(await jose.exportSPKI(publicKey));
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select label="Algorithm" value={alg} onChange={setAlg} options={ALGS.map((a) => [a, a] as [Alg, string])} />
          <label className="flex items-center gap-2 text-[12px] text-muted">
            kid <input value={kid} onChange={(e) => setKid(e.target.value)} className="h-8 w-28 rounded-lg border border-border bg-surface px-2 font-mono text-[12px]" placeholder="optional" />
          </label>
        </div>
        <Pane title="Payload (claims)" bodyClassName="h-[240px] overflow-auto">
          <CodeEditor value={payload} onChange={setPayload} lang="json" minHeight="240px" />
        </Pane>
        <div className="flex flex-wrap gap-1.5 text-[12px]">
          {[["+1 hour", 3600], ["+1 day", 86400], ["+30 days", 2592000]].map(([l, s]) => (
            <Button key={l as string} size="sm" onClick={() => { try { const p = parseJson(payload) as Record<string, unknown>; const t = Math.floor(Date.now() / 1000); setPayload(JSON.stringify({ ...p, iat: t, exp: t + (s as number) }, null, 2)); } catch {} }}>
              exp {l}
            </Button>
          ))}
        </div>
        {hmac ? (
          <Pane title="Secret" actions={<Toggle checked={b64secret} onChange={setB64} label="Base64" />}>
            <TextArea value={secret} onChange={(e) => setSecret(e.target.value)} rows={2} />
          </Pane>
        ) : (
          <Pane title="Private key (PKCS#8 PEM)" actions={<Button size="sm" onClick={genKeys}>Generate key pair</Button>}>
            <TextArea value={privatePem} onChange={(e) => setPrivatePem(e.target.value)} rows={6} placeholder="-----BEGIN PRIVATE KEY-----" />
          </Pane>
        )}
        {hmac && new TextEncoder().encode(secret).length < Number(alg.slice(2)) / 8 && <Status kind="info">This secret is shorter than {Number(alg.slice(2)) / 8} bytes, the minimum recommended for {alg}.</Status>}
      </div>
      <div className="space-y-3">
        <Pane title="Signed JWT" actions={<CopyButton text={token} />}>
          <div className="min-h-[120px] p-3.5 font-mono text-[12.5px] break-all">
            {token ? token.split(".").map((p, i) => <span key={i} className={["text-[oklch(0.6_0.2_20)]", "text-[oklch(0.58_0.2_300)]", "text-[oklch(0.62_0.14_200)]"][i]}>{p}{i < 2 ? "." : ""}</span>) : <span className="text-faint">{hmac ? "" : "Paste or generate a private key to sign."}</span>}
          </div>
        </Pane>
        {err && <Status kind="error">{err}</Status>}
        {publicPem && (
          <Pane title="Public key (share this to verify)" actions={<CopyButton text={publicPem} />}>
            <pre className="p-3.5 font-mono text-[11.5px] whitespace-pre-wrap">{publicPem}</pre>
          </Pane>
        )}
        <p className="text-xs text-faint">Signing uses the Web Crypto API via jose. Keys never leave your browser.</p>
      </div>
    </div>
  );
}

function Verify() {
  const [token, setToken] = usePref("jwtv:token", "");
  const [key, setKey] = usePref("jwtv:key", "change-me-to-a-long-random-secret-of-32-bytes");
  const [b64, setB64] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; msg: string; header?: unknown; payload?: unknown } | null>(null);

  useEffect(() => {
    let c = false;
    (async () => {
      const t = token.trim().replace(/^Bearer\s+/i, "");
      if (!t) return setRes(null);
      const jose = await import("jose");
      try {
        const header = jose.decodeProtectedHeader(t);
        const alg = String(header.alg);
        let k: Uint8Array | CryptoKey | ReturnType<typeof jose.createLocalJWKSet>;
        const kTrim = key.trim();
        if (alg.startsWith("HS")) k = b64 ? Uint8Array.from(atob(kTrim), (ch) => ch.charCodeAt(0)) : new TextEncoder().encode(key);
        else if (kTrim.startsWith("{")) {
          const jwk = JSON.parse(kTrim);
          k = jwk.keys ? jose.createLocalJWKSet(jwk) : await jose.importJWK(jwk, alg) as CryptoKey;
        } else if (kTrim.includes("BEGIN CERTIFICATE")) k = await jose.importX509(kTrim, alg);
        else k = await jose.importSPKI(kTrim, alg);
        const { payload } = await jose.jwtVerify(t, k as never, { clockTolerance: 0 });
        if (!c) setRes({ ok: true, msg: `Signature valid (${alg}).${payload.exp ? ` Expires ${new Date(payload.exp * 1000).toLocaleString()}.` : ""}`, header, payload });
      } catch (e) {
        const err = e as { code?: string; message: string };
        const msg = err.code === "ERR_JWS_SIGNATURE_VERIFICATION_FAILED" ? "Signature does NOT match this key." : err.code === "ERR_JWT_EXPIRED" ? "Signature is valid, but the token has expired." : err.message;
        if (!c) setRes({ ok: false, msg });
      }
    })();
    return () => {
      c = true;
    };
  }, [token, key, b64]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <Pane title="JWT">
          <TextArea value={token} onChange={(e) => setToken(e.target.value)} rows={7} className="break-all" placeholder="eyJhbGciOi…" />
        </Pane>
        <Pane title="Secret, public key (PEM), certificate or JWK / JWKS" actions={<Toggle checked={b64} onChange={setB64} label="Secret is Base64" />}>
          <TextArea value={key} onChange={(e) => setKey(e.target.value)} rows={7} />
        </Pane>
      </div>
      <div className="space-y-3">
        {res ? <Status kind={res.ok ? "ok" : "error"}>{res.msg}</Status> : <Status kind="info">Paste a token and the key to verify it.</Status>}
        {res?.payload !== undefined && (
          <Pane title="Verified payload">
            <CodeEditor value={JSON.stringify(res.payload, null, 2)} readOnly lang="json" minHeight="0" lineNumbers={false} />
          </Pane>
        )}
        <p className="text-xs text-faint">HS* tokens need the shared secret. RS/PS/ES/EdDSA tokens need the public key, a certificate, or a JWKS like the one at /.well-known/jwks.json.</p>
      </div>
    </div>
  );
}

export default function JwtSign({ preset }: ToolProps) {
  return preset?.mode === "verify" ? <Verify /> : <Sign />;
}
