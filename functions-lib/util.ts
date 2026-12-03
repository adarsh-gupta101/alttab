/* Shared helpers for the /api handlers in /functions/api (routed by worker/index.ts).
   These endpoints exist only for lookups a browser can't do itself (raw DNS, RDAP without CORS,
   response headers of other sites, the caller's IP). They never store anything. */

export type Ctx = { request: Request; env: Record<string, unknown> };

export function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*", ...extra },
  });
}

export const fail = (message: string, status = 400) => json({ error: message }, status);

const PRIVATE = [/^localhost$/i, /\.local$/i, /\.internal$/i, /^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^169\.254\./, /^0\./, /^\[?::1\]?$/, /^\[?f[cd][0-9a-f]{2}:/i, /^\[?fe80:/i, /^metadata\.google\.internal$/i];

/** Validates a user-supplied URL for the outbound fetch helpers (http/https, public hosts only). */
export function publicUrl(raw: string | null): URL {
  if (!raw) throw new Error("Missing url parameter");
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { throw new Error("That isn't a valid URL"); }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Only http and https URLs are allowed");
  if (PRIVATE.some((r) => r.test(u.hostname))) throw new Error("Private and local addresses can't be checked from the edge");
  if (u.port && !["80", "443", "8080", "8443"].includes(u.port)) throw new Error("Only ports 80, 443, 8080 and 8443 are allowed");
  return u;
}

export function hostname(raw: string | null): string {
  const h = (raw ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "").replace(/\.$/, "");
  if (!h || !/^[a-z0-9.-]+$|^[0-9a-f:.]+$/.test(h) || h.length > 253) throw new Error("Enter a valid domain name");
  return h;
}

export const UA = "alttab-devtools/1.0 (+https://alttab.live)";

export async function wrap(fn: () => Promise<Response>) {
  try { return await fn(); } catch (e) { return fail((e as Error).message || "Request failed", 400); }
}
