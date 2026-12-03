import { json, publicUrl, wrap, UA, type Ctx } from "../../functions-lib/util";

/** GET /api/headers?url=…&method=GET: status and response headers of a public URL (body is never returned). */
export const onRequestGet = ({ request }: Ctx) => wrap(async () => {
  const q = new URL(request.url).searchParams;
  const url = publicUrl(q.get("url"));
  const method = q.get("method") === "HEAD" ? "HEAD" : "GET";
  const t0 = Date.now();
  const r = await fetch(url.toString(), { method, redirect: "manual", headers: { "user-agent": q.get("ua") || UA, accept: "text/html,*/*" } });
  const ms = Date.now() - t0;
  const headers: [string, string][] = [];
  r.headers.forEach((v, k) => headers.push([k, v]));
  // Set-Cookie values are folded by Headers; expose each cookie separately when the runtime supports it
  const cookies = (r.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  try { await r.body?.cancel(); } catch { /* ignore */ }
  return json({ url: url.toString(), status: r.status, statusText: r.statusText, ms, headers, cookies });
});
