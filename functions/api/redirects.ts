import { json, publicUrl, wrap, UA, type Ctx } from "../../functions-lib/util";

/** GET /api/redirects?url=…: follows up to 15 redirects one hop at a time and reports each hop. */
export const onRequestGet = ({ request }: Ctx) => wrap(async () => {
  const q = new URL(request.url).searchParams;
  let url = publicUrl(q.get("url"));
  const hops: { url: string; status: number; location?: string; ms: number; server?: string | null; error?: string }[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 15; i++) {
    const t0 = Date.now();
    let r: Response;
    try {
      r = await fetch(url.toString(), { method: "GET", redirect: "manual", headers: { "user-agent": q.get("ua") || UA, accept: "text/html,*/*" } });
    } catch (e) {
      hops.push({ url: url.toString(), status: 0, ms: Date.now() - t0, error: (e as Error).message });
      break;
    }
    try { await r.body?.cancel(); } catch { /* ignore */ }
    const loc = r.headers.get("location");
    hops.push({ url: url.toString(), status: r.status, location: loc ?? undefined, ms: Date.now() - t0, server: r.headers.get("server") });
    if (!(r.status >= 300 && r.status < 400 && loc)) break;
    seen.add(url.toString());
    const next = new URL(loc, url);
    if (seen.has(next.toString())) { hops.push({ url: next.toString(), status: 0, ms: 0, error: "Redirect loop detected" }); break; }
    try { url = publicUrl(next.toString()); } catch (e) { hops.push({ url: next.toString(), status: 0, ms: 0, error: (e as Error).message }); break; }
  }
  return json({ hops, final: hops[hops.length - 1] });
});
