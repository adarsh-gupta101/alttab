"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { bytesToBase64 } from "@/lib/bytes";
import { Button, CopyButton, NumberInput, Pane, TextInput } from "@/components/ui/kit";

const b64url = (b: Uint8Array) => bytesToBase64(b, true);
const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

export default function Pkce() {
  const [len, setLen] = useState(64);
  const [verifier, setVerifier] = useState("");
  const [challenge, setChallenge] = useState("");
  const [state, setState] = useState("");
  const [authUrl, setAuthUrl] = useState("https://auth.example.com/oauth2/authorize");
  const [clientId, setClientId] = useState("my-spa-client");
  const [redirect, setRedirect] = useState("http://localhost:3000/callback");
  const [scope, setScope] = useState("openid profile email");

  function regen() {
    const r = crypto.getRandomValues(new Uint8Array(len));
    setVerifier(Array.from(r, (b) => CHARS[b % CHARS.length]).join(""));
    setState(b64url(crypto.getRandomValues(new Uint8Array(16))));
  }
  useEffect(regen, [len]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!verifier) return;
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)).then((h) => setChallenge(b64url(new Uint8Array(h))));
  }, [verifier]);

  const url = `${authUrl}?${new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirect, scope, state, code_challenge: challenge, code_challenge_method: "S256" })}`;
  const token = `curl -X POST ${authUrl.replace(/authorize$/, "token")} \\\n  -d grant_type=authorization_code \\\n  -d client_id=${clientId} \\\n  -d redirect_uri=${encodeURIComponent(redirect)} \\\n  -d code=<CODE_FROM_CALLBACK> \\\n  -d code_verifier=${verifier}`;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex items-center gap-2"><NumberInput label="Verifier length (43–128)" value={len} onChange={(v) => setLen(Math.min(128, Math.max(43, v)))} min={43} max={128} /><Button variant="primary" onClick={regen}><RefreshCw className="h-4 w-4" /> Regenerate</Button></div>
        <Pane title="code_verifier (keep in the client, send only to the token endpoint)" actions={<CopyButton text={verifier} />}><TextInput value={verifier} onChange={(e) => setVerifier(e.target.value)} className="m-3 w-[calc(100%-24px)] font-mono" /></Pane>
        <Pane title="code_challenge = BASE64URL(SHA256(verifier))" actions={<CopyButton text={challenge} />}><p className="p-3.5 font-mono text-[13px] break-all">{challenge}</p></Pane>
        <Pane title="state (CSRF protection)" actions={<CopyButton text={state} />}><p className="p-3.5 font-mono text-[13px] break-all">{state}</p></Pane>
      </div>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface p-3">
          <TextInput value={authUrl} onChange={(e) => setAuthUrl(e.target.value)} placeholder="Authorize endpoint" className="col-span-2 font-mono" />
          <TextInput value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="client_id" />
          <TextInput value={scope} onChange={(e) => setScope(e.target.value)} placeholder="scope" />
          <TextInput value={redirect} onChange={(e) => setRedirect(e.target.value)} placeholder="redirect_uri" className="col-span-2 font-mono" />
        </div>
        <Pane title="1. Send the user to" actions={<CopyButton text={url} />}><p className="p-3.5 font-mono text-[11.5px] break-all">{url}</p></Pane>
        <Pane title="2. Exchange the code" actions={<CopyButton text={token} />}><pre className="overflow-x-auto p-3.5 font-mono text-[11.5px]">{token}</pre></Pane>
        <p className="text-xs text-faint">Generated with crypto.getRandomValues and SHA-256 (RFC 7636). Always use S256, never the plain method.</p>
      </div>
    </div>
  );
}
