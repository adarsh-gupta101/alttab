import { fail, publicUrl, UA, type Ctx } from "../../functions-lib/util";

/**
 * POST /api/proxy: forwards one HTTP request for the REST and GraphQL clients so they work with APIs
 * that don't send CORS headers.
 *
 * Request:  header `x-alttab-request` = encodeURIComponent(JSON {url, method, headers: [k, v][]}),
 *           body = the raw request body (if any).
 * Response: the upstream body as-is, with upstream details in header `x-alttab-response` =
 *           encodeURIComponent(JSON {status, statusText, url, headers: [k, v][], redirects, truncated}).
 *
 * Guard rails: same-origin callers only, public http(s) hosts only (re-checked on every redirect),
 * 5 MB request body, 10 MB response body, 30 s timeout. Nothing is logged or stored.
 */
const MAX_REQ = 5 * 1024 * 1024;
const MAX_RES = 10 * 1024 * 1024;
const MAX_HOPS = 5;
const DROP = new Set(["host", "content-length", "connection", "keep-alive", "transfer-encoding", "upgrade", "te", "trailer", "proxy-authorization", "proxy-connection"]);
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

type Spec = { url: string; method: string; headers: [string, string][] };

export const onRequestPost = async ({ request }: Ctx) => {
  try {
    // Only alttab's own pages may use the proxy (browsers always send Origin on cross-site POSTs).
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return fail("The proxy is only available to alttab pages", 403);

    let spec: Spec;
    try { spec = JSON.parse(decodeURIComponent(request.headers.get("x-alttab-request") ?? "")); } catch { return fail("Missing or invalid x-alttab-request header"); }
    const method = String(spec.method || "GET").toUpperCase();
    if (!METHODS.has(method)) return fail(`Method ${method} isn't supported`);

    const headers = new Headers();
    for (const [k, v] of Array.isArray(spec.headers) ? spec.headers : []) {
      const key = String(k).trim().toLowerCase();
      if (!key || DROP.has(key) || key.startsWith("cf-") || key.startsWith("x-forwarded-")) continue;
      try { headers.append(key, String(v)); } catch { return fail(`Invalid header: ${k}`); }
    }
    if (!headers.has("user-agent")) headers.set("user-agent", UA);

    let body: ArrayBuffer | undefined;
    if (method !== "GET" && method !== "HEAD") {
      body = await request.arrayBuffer();
      if (body.byteLength > MAX_REQ) return fail("Request body is larger than 5 MB", 413);
      if (!body.byteLength) body = undefined;
    }

    // Follow redirects by hand so every hop is checked against private/internal addresses.
    let target = publicUrl(spec.url);
    let m = method;
    let r: Response | undefined;
    const redirects: string[] = [];
    const signal = AbortSignal.timeout(30_000);
    for (let hop = 0; ; hop++) {
      r = await fetch(target.toString(), { method: m, headers, body, redirect: "manual", signal });
      const loc = r.headers.get("location");
      if (r.status < 300 || r.status >= 400 || r.status === 304 || !loc) break;
      if (hop >= MAX_HOPS) return fail(`Too many redirects (more than ${MAX_HOPS})`, 508);
      try { await r.body?.cancel(); } catch { /* ignore */ }
      redirects.push(target.toString());
      target = publicUrl(new URL(loc, target).toString());
      if (r.status === 303 || ((r.status === 301 || r.status === 302) && m === "POST")) { m = "GET"; body = undefined; headers.delete("content-type"); }
    }

    // Read up to MAX_RES bytes of the response.
    const chunks: Uint8Array[] = [];
    let size = 0, truncated = false;
    if (r.body && m !== "HEAD") {
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (size + value.byteLength > MAX_RES) { chunks.push(value.subarray(0, MAX_RES - size)); size = MAX_RES; truncated = true; await reader.cancel(); break; }
        chunks.push(value);
        size += value.byteLength;
      }
    }
    const out = new Uint8Array(size);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.byteLength; }

    const upstream: [string, string][] = [];
    r.headers.forEach((v, k) => { if (k !== "set-cookie") upstream.push([k, v]); });
    for (const c of (r.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? []) upstream.push(["set-cookie", c]);

    const meta = { status: r.status, statusText: r.statusText, url: target.toString(), headers: upstream, redirects, truncated };
    return new Response(out, {
      status: 200,
      headers: {
        "content-type": r.headers.get("content-type") ?? "application/octet-stream",
        "cache-control": "no-store",
        "x-alttab-response": encodeURIComponent(JSON.stringify(meta)),
      },
    });
  } catch (e) {
    const err = e as Error;
    if (err.name === "TimeoutError" || err.name === "AbortError") return fail("The server didn't respond within 30 seconds", 504);
    return fail(err.message || "Request failed", 502);
  }
};
