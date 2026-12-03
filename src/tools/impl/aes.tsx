"use client";

import { useState } from "react";
import { Lock, Unlock, RefreshCw } from "lucide-react";
import { base64ToBytes, bytesToBase64, bytesToHex } from "@/lib/bytes";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, NumberInput, Pane, Segmented, Select, Status, TextArea, TextInput } from "@/components/ui/kit";

const hexTo = (h: string) => new Uint8Array(h.replace(/\s/g, "").match(/../g)?.map((x) => parseInt(x, 16)) ?? []);

export default function Aes() {
  const [dir, setDir] = useState<"enc" | "dec">("enc");
  const [mode, setMode] = useState<"AES-GCM" | "AES-CBC" | "AES-CTR">("AES-GCM");
  const [keyMode, setKeyMode] = useState<"pass" | "raw">("pass");
  const [pass, setPass] = usePref("aes:pass", "my secret passphrase");
  const [rawKey, setRawKey] = useState(() => bytesToHex(crypto.getRandomValues(new Uint8Array(32))));
  const [bits, setBits] = useState(256);
  const [iters, setIters] = useState(600000);
  const [input, setInput] = usePref("aes:input", "Meet me at the usual place at 9.");
  const [out, setOut] = useState("");
  const [detail, setDetail] = useState<[string, string][]>([]);
  const [err, setErr] = useState("");

  async function key(salt: Uint8Array) {
    if (keyMode === "raw") {
      const k = hexTo(rawKey);
      if (![16, 24, 32].includes(k.length)) throw new Error("Raw key must be 16, 24 or 32 bytes (32, 48 or 64 hex chars).");
      return crypto.subtle.importKey("raw", k as BufferSource, mode, false, ["encrypt", "decrypt"]);
    }
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: iters, hash: "SHA-256" }, base, { name: mode, length: bits }, false, ["encrypt", "decrypt"]);
  }
  const params = (iv: Uint8Array) => (mode === "AES-CTR" ? { name: mode, counter: iv, length: 64 } : { name: mode, iv });

  async function run() {
    setErr("");
    try {
      if (dir === "enc") {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(mode === "AES-GCM" ? 12 : 16));
        const k = await key(salt);
        const ct = new Uint8Array(await crypto.subtle.encrypt(params(iv) as AlgorithmIdentifier, k, new TextEncoder().encode(input)));
        // Self-describing bundle: salt(16) | iv | ciphertext
        const bundle = new Uint8Array((keyMode === "pass" ? 16 : 0) + iv.length + ct.length);
        let p = 0;
        if (keyMode === "pass") { bundle.set(salt, 0); p = 16; }
        bundle.set(iv, p);
        bundle.set(ct, p + iv.length);
        setOut(bytesToBase64(bundle));
        setDetail([["Format", `${keyMode === "pass" ? "salt (16 B) | " : ""}IV (${iv.length} B) | ciphertext${mode === "AES-GCM" ? " + 16 B auth tag" : ""}, Base64`], ["Salt", keyMode === "pass" ? bytesToHex(salt) : "(raw key, none)"], ["IV / nonce", bytesToHex(iv)], ["Ciphertext", bytesToHex(ct).slice(0, 96) + (ct.length > 48 ? "…" : "")], ["KDF", keyMode === "pass" ? `PBKDF2-SHA256, ${iters.toLocaleString()} iterations → ${bits}-bit key` : `raw ${hexTo(rawKey).length * 8}-bit key`]]);
      } else {
        const b = base64ToBytes(input.trim());
        const ivLen = mode === "AES-GCM" ? 12 : 16;
        const salt = keyMode === "pass" ? b.subarray(0, 16) : new Uint8Array();
        const off = keyMode === "pass" ? 16 : 0;
        const iv = b.subarray(off, off + ivLen);
        const ct = b.subarray(off + ivLen);
        const k = await key(salt);
        const pt = await crypto.subtle.decrypt(params(iv) as AlgorithmIdentifier, k, ct as BufferSource);
        setOut(new TextDecoder().decode(pt));
        setDetail([]);
      }
    } catch (e) {
      setOut("");
      setErr(dir === "dec" ? `Decryption failed: wrong key/passphrase, wrong mode, or the data was altered. (${(e as Error).message || "OperationError"})` : (e as Error).message);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Segmented value={dir} onChange={(d) => { setDir(d); if (out) setInput(out); setOut(""); }} options={[["enc", "Encrypt"], ["dec", "Decrypt"]]} />
          <Select value={mode} onChange={setMode} options={[["AES-GCM", "AES-GCM (recommended)"], ["AES-CBC", "AES-CBC"], ["AES-CTR", "AES-CTR"]]} />
        </div>
        <Pane title="Key" actions={<Segmented size="sm" value={keyMode} onChange={setKeyMode} options={[["pass", "Passphrase"], ["raw", "Raw key (hex)"]]} />}>
          <div className="space-y-2 p-3">
            {keyMode === "pass" ? (
              <>
                <TextInput value={pass} onChange={(e) => setPass(e.target.value)} type="text" className="w-full font-mono" />
                <div className="flex gap-2"><Select label="Key size" value={bits} onChange={setBits} options={[[128, "128"], [192, "192"], [256, "256"]]} /><NumberInput label="PBKDF2 iterations" value={iters} onChange={setIters} min={1000} className="w-28" /></div>
              </>
            ) : (
              <div className="flex gap-2"><TextInput value={rawKey} onChange={(e) => setRawKey(e.target.value)} className="flex-1 font-mono" /><Button size="sm" onClick={() => setRawKey(bytesToHex(crypto.getRandomValues(new Uint8Array(32))))}><RefreshCw className="h-3.5 w-3.5" /></Button></div>
            )}
          </div>
        </Pane>
        <Pane title={dir === "enc" ? "Plaintext" : "Ciphertext (Base64 bundle)"}><TextArea value={input} onChange={(e) => setInput(e.target.value)} rows={8} className="break-all" /></Pane>
        <Button variant="primary" onClick={run} className="w-full">{dir === "enc" ? <><Lock className="h-4 w-4" /> Encrypt</> : <><Unlock className="h-4 w-4" /> Decrypt</>}</Button>
      </div>
      <div className="space-y-3">
        {err && <Status kind="error">{err}</Status>}
        {out && <Pane title={dir === "enc" ? "Encrypted (Base64)" : "Decrypted text"} actions={<CopyButton text={out} />}><p className="p-3.5 font-mono text-[13px] break-all whitespace-pre-wrap">{out}</p></Pane>}
        {detail.length > 0 && <Pane title="Details"><table className="w-full text-[12px]"><tbody>{detail.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-28 px-3 py-1.5 text-muted">{k}</td><td className="px-3 py-1.5 font-mono break-all">{v}</td></tr>)}</tbody></table></Pane>}
        <p className="text-xs text-faint">Uses the browser&apos;s Web Crypto API. GCM authenticates the data, so tampering is detected; CBC and CTR do not. A fresh random salt and IV are used every time.</p>
      </div>
    </div>
  );
}
