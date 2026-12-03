"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { bytesToBase64, bytesToHex, base64ToBytes } from "@/lib/bytes";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Segmented, Select, Status, TextArea, TextInput } from "@/components/ui/kit";

const PRESETS: Record<string, { algo: string; enc: "hex" | "base64"; header: string; fmt: (h: string, ts?: string) => string; note: string }> = {
  generic: { algo: "SHA-256", enc: "hex", header: "", fmt: (h) => h, note: "" },
  github: { algo: "SHA-256", enc: "hex", header: "X-Hub-Signature-256", fmt: (h) => `sha256=${h}`, note: "GitHub signs the raw request body with your webhook secret." },
  stripe: { algo: "SHA-256", enc: "hex", header: "Stripe-Signature", fmt: (h, ts) => `t=${ts},v1=${h}`, note: "Stripe signs `${timestamp}.${rawBody}`. Use the t= value from the header as the timestamp." },
  slack: { algo: "SHA-256", enc: "hex", header: "X-Slack-Signature", fmt: (h) => `v0=${h}`, note: "Slack signs `v0:${X-Slack-Request-Timestamp}:${rawBody}`." },
  shopify: { algo: "SHA-256", enc: "base64", header: "X-Shopify-Hmac-Sha256", fmt: (h) => h, note: "Shopify uses Base64 of HMAC-SHA256 over the raw body." },
  razorpay: { algo: "SHA-256", enc: "hex", header: "X-Razorpay-Signature", fmt: (h) => h, note: "Razorpay signs the raw body with the webhook secret." },
};

export default function Hmac() {
  const [msg, setMsg] = usePref("hmac:msg", '{"event":"payment.captured","id":"pay_123"}');
  const [key, setKey] = usePref("hmac:key", "whsec_test_secret");
  const [keyEnc, setKeyEnc] = useState<"text" | "hex" | "base64">("text");
  const [preset, setPreset] = useState("generic");
  const [algo, setAlgo] = useState("SHA-256");
  const [ts, setTs] = useState(String(Math.floor(Date.now() / 1000)));
  const [expected, setExpected] = useState("");
  const [out, setOut] = useState<{ hex: string; b64: string } | null>(null);
  const p = PRESETS[preset];

  useEffect(() => {
    (async () => {
      try {
        const k = keyEnc === "hex" ? new Uint8Array(key.match(/../g)?.map((h) => parseInt(h, 16)) ?? []) : keyEnc === "base64" ? base64ToBytes(key) : new TextEncoder().encode(key);
        const ck = await crypto.subtle.importKey("raw", k as BufferSource, { name: "HMAC", hash: preset === "generic" ? algo : p.algo }, false, ["sign"]);
        const data = preset === "stripe" ? `${ts}.${msg}` : preset === "slack" ? `v0:${ts}:${msg}` : msg;
        const sig = new Uint8Array(await crypto.subtle.sign("HMAC", ck, new TextEncoder().encode(data)));
        setOut({ hex: bytesToHex(sig), b64: bytesToBase64(sig) });
      } catch {
        setOut(null);
      }
    })();
  }, [msg, key, keyEnc, algo, preset, ts, p.algo]);

  const main = out ? p.fmt(p.enc === "base64" ? out.b64 : out.hex, ts) : "";
  const exp = expected.trim().replace(/^(sha256=|v0=|t=\d+,v1=)/, "");
  const match = out && exp ? [out.hex, out.b64].some((x) => x === exp) || main === expected.trim() : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Select label="Preset" value={preset} onChange={setPreset} options={[["generic", "Generic HMAC"], ["github", "GitHub webhook"], ["stripe", "Stripe webhook"], ["slack", "Slack request"], ["shopify", "Shopify webhook"], ["razorpay", "Razorpay webhook"]]} />
          {preset === "generic" && <Select label="Hash" value={algo} onChange={setAlgo} options={[["SHA-1", "SHA-1"], ["SHA-256", "SHA-256"], ["SHA-384", "SHA-384"], ["SHA-512", "SHA-512"]]} />}
        </div>
        {p.note && <Status kind="info">{p.note}</Status>}
        <Pane title="Message / raw request body"><TextArea value={msg} onChange={(e) => setMsg(e.target.value)} rows={8} /></Pane>
        <Pane title="Secret key" actions={<Segmented size="sm" value={keyEnc} onChange={setKeyEnc} options={[["text", "Text"], ["hex", "Hex"], ["base64", "Base64"]]} />}><TextArea value={key} onChange={(e) => setKey(e.target.value)} rows={2} /></Pane>
        {(preset === "stripe" || preset === "slack") && <label className="flex items-center gap-2 text-[12px] text-muted">Timestamp <TextInput value={ts} onChange={(e) => setTs(e.target.value)} className="w-40 font-mono" /></label>}
      </div>
      <div className="space-y-3">
        {out && (
          <>
            <Pane title={p.header ? `${p.header} header value` : "Signature"} actions={<CopyButton text={main} />}><p className="p-3.5 font-mono text-[13px] break-all">{main}</p></Pane>
            <Pane title="Hex" actions={<CopyButton text={out.hex} />}><p className="p-3.5 font-mono text-[12px] break-all text-muted">{out.hex}</p></Pane>
            <Pane title="Base64" actions={<CopyButton text={out.b64} />}><p className="p-3.5 font-mono text-[12px] break-all text-muted">{out.b64}</p></Pane>
          </>
        )}
        <Pane title="Verify: paste the signature you received">
          <div className="p-3"><TextInput value={expected} onChange={(e) => setExpected(e.target.value)} className="w-full font-mono" placeholder="sha256=… or the raw signature" /></div>
          {match !== null && <div className={clsx("mx-3 mb-3 rounded-lg px-3 py-2 text-sm font-semibold", match ? "bg-ok/10 text-ok" : "bg-bad/10 text-bad")}>{match ? "✓ Signatures match" : "✗ Signatures don't match: check the secret and that you used the exact raw body"}</div>}
        </Pane>
        <p className="text-xs text-faint">In production, compare signatures with a constant-time function (crypto.timingSafeEqual, hmac.compare_digest).</p>
      </div>
    </div>
  );
}
