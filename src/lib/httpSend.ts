/* Sends an HTTP request for the REST/GraphQL clients, either straight from the browser or through
   alttab's /api/proxy Worker (which isn't subject to CORS). */

export type Route = "auto" | "direct" | "proxy";

export type HttpResult = {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: ArrayBuffer;
  url: string;
  via: "direct" | "proxy";
  redirects: string[];
  truncated: boolean;
};

type Req = { url: string; method: string; headers: Headers; body?: string };

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?)|\.local$|\.internal$/i;

export const isPrivateUrl = (url: string) => {
  try { return PRIVATE_HOST.test(new URL(url).hostname); } catch { return false; }
};

async function direct({ url, method, headers, body }: Req): Promise<HttpResult> {
  const r = await fetch(url, { method, headers, body, redirect: "follow" });
  return { status: r.status, statusText: r.statusText, headers: [...r.headers.entries()], body: await r.arrayBuffer(), url: r.url || url, via: "direct", redirects: r.redirected ? [url] : [], truncated: false };
}

async function proxy({ url, method, headers, body }: Req): Promise<HttpResult> {
  const spec = { url, method, headers: [...headers.entries()] };
  let r: Response;
  try {
    r = await fetch("/api/proxy", { method: "POST", headers: { "x-alttab-request": encodeURIComponent(JSON.stringify(spec)) }, body });
  } catch (e) {
    throw new Error(`Couldn't reach alttab's proxy: ${(e as Error).message}`);
  }
  const meta = r.headers.get("x-alttab-response");
  if (!meta) {
    const type = r.headers.get("content-type") ?? "";
    if (type.includes("json")) {
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      throw new Error(j.error ?? `Proxy error (HTTP ${r.status})`);
    }
    throw new Error("alttab's proxy isn't available here. It runs on the deployed site (or `npx wrangler dev` locally).");
  }
  const m = JSON.parse(decodeURIComponent(meta)) as Omit<HttpResult, "body" | "via">;
  return { ...m, body: await r.arrayBuffer(), via: "proxy" };
}

/** In "auto" mode, tries the browser first and falls back to the proxy when the request is blocked (CORS etc.). */
export async function sendHttp(req: Req, route: Route): Promise<HttpResult> {
  if (route === "proxy") return proxy(req);
  if (route === "direct") return direct(req);
  try {
    return await direct(req);
  } catch (e) {
    if (isPrivateUrl(req.url)) throw e; // the proxy can't reach localhost / private networks
    return proxy(req);
  }
}

export const ROUTE_OPTIONS: [Route, string][] = [
  ["auto", "Auto"],
  ["direct", "Browser"],
  ["proxy", "Proxy"],
];

export const ROUTE_HELP: Record<Route, string> = {
  auto: "Sends from your browser first; if the API blocks browser requests (CORS), retries through alttab's proxy.",
  direct: "Sends straight from your browser. alttab never sees the request, but APIs without CORS headers will be blocked.",
  proxy: "Sends through alttab's Cloudflare proxy, which isn't affected by CORS. Nothing is logged or stored. Can't reach localhost or private networks.",
};
