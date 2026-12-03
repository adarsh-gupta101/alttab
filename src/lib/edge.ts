/** Calls one of alttab's Cloudflare Worker API endpoints under /api. */
export async function edge<T = Record<string, unknown>>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/${path}`, init);
  } catch (e) {
    throw new Error(`Network error: ${(e as Error).message}`);
  }
  const type = r.headers.get("content-type") ?? "";
  if (!type.includes("json")) {
    if (r.status === 404 || type.includes("html")) throw new Error("This lookup runs on alttab's edge functions, which aren't available here. Deploy to Cloudflare or run `npm run build && npx wrangler dev` locally.");
    throw new Error(`Unexpected response (HTTP ${r.status})`);
  }
  const data = (await r.json()) as T & { error?: string };
  if (!r.ok || data.error) throw new Error(data.error ?? `HTTP ${r.status}`);
  return data;
}
