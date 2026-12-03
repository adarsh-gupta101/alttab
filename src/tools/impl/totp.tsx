"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, NumberInput, Pane, Select, Status, TextInput } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */

export default function Totp() {
  const [secret, setSecret] = usePref("totp:secret", "JBSWY3DPEHPK3PXP");
  const [issuer, setIssuer] = useState("alttab");
  const [label, setLabel] = useState("ada@example.com");
  const [digits, setDigits] = useState(6);
  const [period, setPeriod] = useState(30);
  const [algo, setAlgo] = useState("SHA1");
  const [lib, setLib] = useState<any>(null);
  const [now, setNow] = useState(Date.now());
  const [check, setCheck] = useState("");
  const [qr, setQr] = useState("");

  useEffect(() => { import("otpauth").then(setLib); }, []);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);

  const totp = useMemo(() => {
    if (!lib) return null;
    try {
      const s = secret.trim();
      if (s.startsWith("otpauth://")) return lib.URI.parse(s);
      return new lib.TOTP({ issuer, label, algorithm: algo, digits, period, secret: lib.Secret.fromBase32(s.replace(/\s/g, "").toUpperCase()) });
    } catch {
      return null;
    }
  }, [lib, secret, issuer, label, algo, digits, period]);

  const uri = totp?.toString() ?? "";
  useEffect(() => { if (uri) import("qrcode").then((Q) => Q.toDataURL(uri, { margin: 1, width: 200 }).then(setQr)); }, [uri]);

  const step = totp?.period ?? period;
  const remain = step - (Math.floor(now / 1000) % step);
  const code = totp?.generate({ timestamp: now }) ?? "";
  const prev = totp?.generate({ timestamp: now - step * 1000 }) ?? "";
  const next = totp?.generate({ timestamp: now + step * 1000 }) ?? "";
  const delta = totp && check.trim() ? totp.validate({ token: check.trim(), window: 2, timestamp: now }) : undefined;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <label className="block text-[12px] text-muted">Secret (Base32) or otpauth:// URI<div className="mt-1 flex gap-2"><TextInput value={secret} onChange={(e) => setSecret(e.target.value)} className="flex-1 font-mono" /><Button size="sm" onClick={() => lib && setSecret(new lib.Secret({ size: 20 }).base32)}><RefreshCw className="h-3.5 w-3.5" /> New</Button></div></label>
        <div className="grid grid-cols-2 gap-2"><TextInput value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="Issuer" /><TextInput value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Account" /></div>
        <div className="flex flex-wrap gap-2"><Select label="Digits" value={digits} onChange={setDigits} options={[[6, "6"], [8, "8"]]} /><NumberInput label="Period s" value={period} onChange={setPeriod} min={10} max={120} /><Select label="Algorithm" value={algo} onChange={setAlgo} options={[["SHA1", "SHA1"], ["SHA256", "SHA256"], ["SHA512", "SHA512"]]} /></div>
        {!totp && <Status kind="error">That isn&apos;t a valid Base32 secret or otpauth:// URI.</Status>}
        {qr && <div className="flex items-center gap-4"><img src={qr} alt="QR code" className="h-40 w-40 rounded-lg bg-white p-1" /><p className="text-[12px] text-muted">Scan with Google Authenticator, 1Password, Authy… to compare codes.</p></div>}
        {uri && <div className="flex items-center gap-2"><code className="flex-1 truncate font-mono text-[11px] text-muted">{uri}</code><CopyButton text={uri} label="" /></div>}
      </div>
      <div className="space-y-3">
        {totp && (
          <div className="rounded-2xl border border-border bg-surface p-6 text-center shadow-card">
            <div className="font-mono text-5xl font-bold tracking-[0.2em] text-accent tabular-nums">{code.replace(/(\d{3})(?=\d)/g, "$1 ")}</div>
            <div className="mx-auto mt-4 h-1.5 max-w-xs overflow-hidden rounded-full bg-surface-3"><div className={remain <= 5 ? "h-full bg-bad" : "h-full bg-accent"} style={{ width: `${(remain / step) * 100}%`, transition: "width .25s linear" }} /></div>
            <p className="mt-2 text-sm text-muted">{remain}s left · previous <span className="font-mono">{prev}</span> · next <span className="font-mono">{next}</span></p>
            <div className="mt-2 flex justify-center"><CopyButton text={code} /></div>
          </div>
        )}
        <Pane title="Verify a code">
          <div className="space-y-2 p-3">
            <TextInput value={check} onChange={(e) => setCheck(e.target.value)} placeholder="123456" className="w-full font-mono" />
            {delta !== undefined && <p className={delta === null ? "text-sm text-bad" : "text-sm text-ok"}>{delta === null ? "✗ Not valid within ±2 periods" : delta === 0 ? "✓ Valid now" : `✓ Valid, ${delta > 0 ? "ahead" : "behind"} by ${Math.abs(delta)} period(s): check the device clock`}</p>}
          </div>
        </Pane>
        <p className="text-xs text-faint">RFC 6238 TOTP computed in your browser. Treat secrets like passwords.</p>
      </div>
    </div>
  );
}
