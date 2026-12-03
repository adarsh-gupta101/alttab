/* Cloudflare Worker entry: serves the static site from ./out and routes /api/* to the
   network-tool handlers in /functions/api (written in the Pages Functions style). */
import * as dns from "../functions/api/dns";
import * as headers from "../functions/api/headers";
import * as ip from "../functions/api/ip";
import * as mac from "../functions/api/mac";
import * as proxy from "../functions/api/proxy";
import * as redirects from "../functions/api/redirects";
import * as speed from "../functions/api/speed";
import * as ssl from "../functions/api/ssl";
import * as whois from "../functions/api/whois";

type Ctx = { request: Request; env: Record<string, unknown> };
type Handler = (ctx: Ctx) => Response | Promise<Response>;
type Module = { onRequestGet?: Handler; onRequestPost?: Handler };
type Env = { ASSETS: { fetch: (req: Request) => Promise<Response> } } & Record<string, unknown>;

const ROUTES: Record<string, Module> = { dns, headers, ip, mac, proxy, redirects, speed, ssl, whois };

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const m = /^\/api\/([a-z]+)\/?$/.exec(url.pathname);
    if (!m) return env.ASSETS.fetch(request);

    const mod = ROUTES[m[1]];
    if (!mod) return Response.json({ error: "Unknown endpoint" }, { status: 404 });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const handler = request.method === "GET" || request.method === "HEAD" ? mod.onRequestGet : request.method === "POST" ? mod.onRequestPost : undefined;
    if (!handler) return Response.json({ error: "Method not allowed" }, { status: 405 });
    try {
      return await handler({ request, env });
    } catch (e) {
      return Response.json({ error: (e as Error).message || "Request failed" }, { status: 500 });
    }
  },
};
