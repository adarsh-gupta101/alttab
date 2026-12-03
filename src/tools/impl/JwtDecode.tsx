"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { base64ToUtf8 } from "@/lib/bytes";
import { CodeEditor, CopyButton, Pane, Status, TextArea } from "@/components/ui/kit";

// A harmless demo token. The signature segment is a placeholder.
const SAMPLE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTczMzEwMDAwMCwiZXhwIjoxODk2MTAwMDAwfQ.6V1FvJm7J0V1Q8u9iH0m4qWb8w5gWm5mQ8n3m7e2c1A";

const CLAIMS: Record<string, string> = {
  iss: "Issuer", sub: "Subject", aud: "Audience", exp: "Expires at", nbf: "Not before", iat: "Issued at", jti: "JWT ID",
  name: "Name", email: "Email", scope: "Scope", azp: "Authorized party", sid: "Session ID", nonce: "Nonce", role: "Role", roles: "Roles",
};
const TIME_CLAIMS = new Set(["exp", "nbf", "iat", "auth_time", "updated_at"]);

function rel(sec: number) {
  const d = sec * 1000 - Date.now();
  const abs = Math.abs(d);
  const units: [number, string][] = [[86400000 * 365, "year"], [86400000 * 30, "month"], [86400000, "day"], [3600000, "hour"], [60000, "minute"], [1000, "second"]];
  for (const [ms, u] of units) if (abs >= ms) {
    const n = Math.round(abs / ms);
    return d > 0 ? `in ${n} ${u}${n > 1 ? "s" : ""}` : `${n} ${u}${n > 1 ? "s" : ""} ago`;
  }
  return "now";
}

export default function JwtDecode() {
  const [token, setToken] = usePref("input:jwt", SAMPLE);

  const r = useMemo(() => {
    const t = token.trim().replace(/^Bearer\s+/i, "");
    if (!t) return null;
    const parts = t.split(".");
    if (parts.length === 5) return { error: "This is a JWE (encrypted token, 5 parts). Its payload can't be read without the decryption key." };
    if (parts.length !== 3) return { error: `A JWT has 3 parts separated by dots; this has ${parts.length}.` };
    try {
      const header = JSON.parse(base64ToUtf8(parts[0]));
      const payload = JSON.parse(base64ToUtf8(parts[1]));
      return { header, payload, sig: parts[2], parts };
    } catch (e) {
      return { error: "Could not decode: " + (e as Error).message };
    }
  }, [token]);

  const payload = r && "payload" in r ? (r.payload as Record<string, unknown>) : null;
  const exp = typeof payload?.exp === "number" ? payload.exp : undefined;
  const nbf = typeof payload?.nbf === "number" ? payload.nbf : undefined;
  const now = Date.now() / 1000;
  const status = exp === undefined ? null : exp < now ? "expired" : nbf !== undefined && nbf > now ? "notyet" : "valid";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div>
        <Pane title="Encoded token" actions={<CopyButton text={token} />}>
          <TextArea value={token} onChange={(e) => setToken(e.target.value)} rows={12} className="break-all" placeholder="Paste a JWT (with or without “Bearer ”)…" />
        </Pane>
        {r && "parts" in r && r.parts && (
          <div className="mt-3 rounded-xl border border-border bg-surface p-3.5 font-mono text-[12px] leading-relaxed break-all">
            <span className="text-[oklch(0.6_0.2_20)]">{r.parts[0]}</span>.<span className="text-[oklch(0.58_0.2_300)]">{r.parts[1]}</span>.<span className="text-[oklch(0.62_0.14_200)]">{r.parts[2]}</span>
          </div>
        )}
        {r && "error" in r && <Status kind="error">{r.error}</Status>}
        <p className="mt-3 text-xs text-faint">Decoding happens in your browser. The signature is not verified here; use the JWT Signature Verifier for that.</p>
      </div>
      {r && "header" in r && (
        <div className="space-y-4">
          {status && (
            <div
              className={clsx(
                "rounded-xl border px-4 py-3 text-sm",
                status === "valid" && "border-ok/30 bg-ok/8",
                status === "expired" && "border-bad/30 bg-bad/8",
                status === "notyet" && "border-warn/30 bg-warn/10",
              )}
            >
              <span className={clsx("font-semibold", status === "valid" ? "text-ok" : status === "expired" ? "text-bad" : "text-warn")}>
                {status === "valid" ? "Not expired" : status === "expired" ? "Expired" : "Not valid yet"}
              </span>
              <span className="text-muted">
                {" "}
                · expires {new Date(exp! * 1000).toLocaleString()} ({rel(exp!)})
              </span>
            </div>
          )}
          <Pane title={<span className="text-[oklch(0.6_0.2_20)]">Header · {String(r.header.alg ?? "?")}</span>} actions={<CopyButton text={JSON.stringify(r.header, null, 2)} />}>
            <CodeEditor value={JSON.stringify(r.header, null, 2)} readOnly lang="json" minHeight="0" lineNumbers={false} />
          </Pane>
          <Pane title={<span className="text-[oklch(0.58_0.2_300)]">Payload</span>} actions={<CopyButton text={JSON.stringify(r.payload, null, 2)} />}>
            <CodeEditor value={JSON.stringify(r.payload, null, 2)} readOnly lang="json" minHeight="0" lineNumbers={false} />
          </Pane>
          <Pane title="Claims">
            <table className="w-full text-[13px]">
              <tbody>
                {Object.entries(payload ?? {}).map(([k, v]) => (
                  <tr key={k} className="border-b border-border last:border-0">
                    <td className="w-32 px-3.5 py-2 align-top font-mono text-[12px] text-accent">{k}</td>
                    <td className="px-3.5 py-2 align-top text-muted">{CLAIMS[k] ?? ""}</td>
                    <td className="px-3.5 py-2 align-top font-mono text-[12px] break-all">
                      {TIME_CLAIMS.has(k) && typeof v === "number" ? (
                        <>
                          {new Date(v * 1000).toLocaleString()} <span className="text-faint">({rel(v)})</span>
                        </>
                      ) : typeof v === "object" ? JSON.stringify(v) : String(v)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Pane>
        </div>
      )}
    </div>
  );
}
