"use client";

import { useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { Button, CopyButton, NumberInput, Pane, Segmented, Status, TextInput } from "@/components/ui/kit";

export default function PasswordHash({ preset }: ToolProps) {
  const algo = (preset?.algo as string) ?? "bcrypt";
  const [mode, setMode] = useState<"hash" | "verify">("hash");
  const [pw, setPw] = useState("correct horse battery staple");
  const [cost, setCost] = useState(12);
  const [mem, setMem] = useState(19456);
  const [iter, setIter] = useState(2);
  const [par, setPar] = useState(1);
  const [hash, setHash] = useState("");
  const [check, setCheck] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  const [ms, setMs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function run() {
    setErr("");
    setBusy(true);
    setResult(null);
    const t0 = performance.now();
    try {
      const hw = await import("hash-wasm");
      if (mode === "hash") {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const h = algo === "bcrypt" ? await hw.bcrypt({ password: pw, salt, costFactor: cost, outputType: "encoded" }) : await hw.argon2id({ password: pw, salt, parallelism: par, iterations: iter, memorySize: mem, hashLength: 32, outputType: "encoded" });
        setHash(h);
      } else {
        const ok = algo === "bcrypt" || check.startsWith("$2") ? await hw.bcryptVerify({ password: pw, hash: check.trim() }) : await hw.argon2Verify({ password: pw, hash: check.trim() });
        setResult(ok);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setMs(performance.now() - t0);
      setBusy(false);
    }
  }

  const parts = hash.match(/^\$(2[abxy]?)\$(\d+)\$(.{22})(.*)$/) ?? hash.match(/^\$(argon2\w+)\$v=(\d+)\$(m=\d+,t=\d+,p=\d+)\$([^$]+)\$(.+)$/);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <Segmented value={mode} onChange={setMode} options={[["hash", "Hash a password"], ["verify", "Verify against a hash"]]} />
        <label className="block text-[12px] text-muted">Password<TextInput value={pw} onChange={(e) => setPw(e.target.value)} className="mt-1 w-full font-mono" /></label>
        {mode === "verify" && <label className="block text-[12px] text-muted">Hash<TextInput value={check} onChange={(e) => setCheck(e.target.value)} placeholder={algo === "bcrypt" ? "$2b$12$…" : "$argon2id$v=19$m=…"} className="mt-1 w-full font-mono" /></label>}
        {mode === "hash" && (algo === "bcrypt" ? (
          <div><NumberInput label="Cost factor (rounds = 2^cost)" value={cost} onChange={setCost} min={4} max={16} /><p className="mt-1 text-[11.5px] text-faint">12 is a common choice in 2026. Each +1 doubles the time.</p></div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2"><NumberInput label="Memory KiB" value={mem} onChange={setMem} min={1024} max={1048576} /><NumberInput label="Iterations" value={iter} onChange={setIter} min={1} max={10} /><NumberInput label="Parallelism" value={par} onChange={setPar} min={1} max={8} /></div>
            <p className="text-[11.5px] text-faint">OWASP minimum: Argon2id with m=19456 (19 MiB), t=2, p=1.</p>
          </div>
        ))}
        <Button variant="primary" onClick={run} disabled={busy} className="w-full">{busy ? "Working…" : mode === "hash" ? `Hash with ${algo === "bcrypt" ? "bcrypt" : "Argon2id"}` : "Verify"}</Button>
        {algo === "bcrypt" && new TextEncoder().encode(pw).length > 72 && <Status kind="info">bcrypt only uses the first 72 bytes of a password.</Status>}
      </div>
      <div className="space-y-3">
        {err && <Status kind="error">{err}</Status>}
        {mode === "hash" && hash && (
          <>
            <Pane title={`Hash · ${ms.toFixed(0)} ms`} actions={<CopyButton text={hash} />}><p className="p-3.5 font-mono text-[13px] break-all">{hash}</p></Pane>
            {parts && <Pane title="Anatomy"><table className="w-full text-[12.5px]"><tbody>{(algo === "bcrypt" ? [["Algorithm", `$${parts[1]}$ (bcrypt)`], ["Cost", `${parts[2]} → ${2 ** +parts[2]} rounds`], ["Salt (22 chars)", parts[3]], ["Hash", parts[4]]] : [["Algorithm", parts[1]], ["Version", parts[2]], ["Parameters", parts[3]], ["Salt (Base64)", parts[4]], ["Hash (Base64)", parts[5]]]).map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-36 px-3.5 py-1.5 text-muted">{k}</td><td className="px-3.5 py-1.5 font-mono break-all">{v}</td></tr>)}</tbody></table></Pane>}
            <p className="text-xs text-faint">A new random salt is used each time, so the same password gives a different hash. Store the whole string.</p>
          </>
        )}
        {mode === "verify" && result !== null && <div className={clsx("rounded-2xl border p-6 text-center text-xl font-bold", result ? "border-ok/30 bg-ok/8 text-ok" : "border-bad/30 bg-bad/8 text-bad")}>{result ? "✓ Password matches" : "✗ Password does not match"}<div className="mt-1 text-xs font-normal text-muted">{ms.toFixed(0)} ms</div></div>}
      </div>
    </div>
  );
}
