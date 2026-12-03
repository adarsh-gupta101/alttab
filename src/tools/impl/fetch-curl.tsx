"use client";

import { useCallback, useState } from "react";
import { Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `fetch("https://api.example.com/v1/orders?expand=items", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: "Bearer sk_test_123",
  },
  body: JSON.stringify({ customer: "cus_42", items: [{ sku: "KB-01", qty: 2 }] }),
  credentials: "include",
});`;

const shq = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;

/** Evaluate the argument list of fetch(...) in a sandboxed Function with only JSON/URLSearchParams available. */
function readFetch(code: string): { url: string; init: Record<string, unknown> } {
  const start = code.search(/\bfetch\s*\(/);
  if (start < 0) throw new Error("No fetch( … ) call found.");
  let i = code.indexOf("(", start) + 1;
  let depth = 1;
  let q: string | null = null;
  const from = i;
  for (; i < code.length && depth; i++) {
    const c = code[i];
    if (q) {
      if (c === "\\") i++;
      else if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") q = c;
    else if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") depth--;
  }
  const args = code.slice(from, i - 1);
  // Unknown identifiers become their own names so variables survive as placeholders.
  const fn = new Function(
    "JSON",
    "URLSearchParams",
    "FormData",
    `"use strict"; const __p = new Proxy({}, { has: (t, k) => !["JSON","URLSearchParams","FormData"].includes(k), get: (t, k) => typeof k === "string" ? "$" + "{" + k + "}" : undefined }); with (__p) { return [${args}]; }`.replace('"use strict"; ', ""),
  );
  class FD {
    parts: [string, unknown][] = [];
    append(k: string, v: unknown) {
      this.parts.push([k, v]);
    }
  }
  const [url, init = {}] = fn(JSON, URLSearchParams, FD) as [string, Record<string, unknown>];
  return { url: String(url), init: init ?? {} };
}

export default function FetchCurl() {
  const [multi, setMulti] = useState(true);
  const [compressed, setCompressed] = useState(false);
  const run = useCallback(
    (input: string) => {
      const { url, init } = readFetch(input);
      const method = String(init.method ?? "GET").toUpperCase();
      const parts = [`curl${method !== "GET" ? ` -X ${method}` : ""} ${shq(url)}`];
      const h = init.headers;
      const headers: [string, string][] = h instanceof Headers ? Array.from(h.entries()) : Array.isArray(h) ? (h as [string, string][]) : Object.entries((h as Record<string, string>) ?? {});
      headers.forEach(([k, v]) => parts.push(`-H ${shq(`${k}: ${v}`)}`));
      const body = init.body as unknown;
      if (body instanceof URLSearchParams) parts.push(`--data ${shq(body.toString())}`);
      else if (body && typeof body === "object" && "parts" in (body as object)) (body as { parts: [string, unknown][] }).parts.forEach(([k, v]) => parts.push(`-F ${shq(`${k}=${typeof v === "string" ? v : "@file"}`)}`));
      else if (body !== undefined && body !== null) parts.push(`--data-raw ${shq(String(body))}`);
      if (init.credentials === "include") parts.push("-b 'session=…' # credentials: include sends cookies");
      if (init.redirect === "follow" || init.redirect === undefined) parts.push("-L");
      if (compressed) parts.push("--compressed");
      return { output: parts.join(multi ? " \\\n  " : " ") + "\n" };
    },
    [multi, compressed],
  );
  return (
    <Transform
      id="fetch-curl"
      sample={SAMPLE}
      run={run}
      inputLang="javascript"
      outputLang="text"
      inputTitle="JavaScript fetch()"
      outputTitle="cURL"
      downloadName="request.sh"
      wrap
      options={
        <>
          <Toggle checked={multi} onChange={setMulti} label="One option per line" />
          <Toggle checked={compressed} onChange={setCompressed} label="--compressed" />
        </>
      }
    />
  );
}
