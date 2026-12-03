/* alttab mock API service worker.
   Answers requests to /__mock/* from the routes defined in the Mock API Server tool.
   Every other request passes straight through to the network untouched. */
const STORE = "alttab-mock-v1";
let routes = null;

async function loadRoutes() {
  if (routes) return routes;
  try {
    const cache = await caches.open(STORE);
    const res = await cache.match("/__mock-routes__");
    routes = res ? await res.json() : [];
  } catch {
    routes = [];
  }
  return routes;
}

async function saveRoutes(r) {
  routes = r;
  const cache = await caches.open(STORE);
  await cache.put("/__mock-routes__", new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json" } }));
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("message", (e) => {
  if (e.data?.type === "set-routes") e.waitUntil(saveRoutes(e.data.routes).then(() => e.source?.postMessage({ type: "routes-saved", count: e.data.routes.length })));
});

function match(pattern, path) {
  const pp = pattern.replace(/^\/+|\/+$/g, "").split("/");
  const xp = path.replace(/^\/+|\/+$/g, "").split("/");
  const wildcard = pp[pp.length - 1] === "*";
  if (!wildcard && pp.length !== xp.length) return null;
  const params = {};
  for (let i = 0; i < pp.length; i++) {
    if (pp[i] === "*") return params;
    if (pp[i].startsWith(":")) params[pp[i].slice(1)] = decodeURIComponent(xp[i] ?? "");
    else if (pp[i] !== xp[i]) return null;
  }
  return params;
}

function render(tpl, ctx) {
  return tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => {
    const v = key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), ctx);
    if (key === "now") return new Date().toISOString();
    if (key === "uuid") return crypto.randomUUID();
    return v == null ? "" : String(v);
  });
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/__mock/")) return;
  event.respondWith(
    (async () => {
      const list = await loadRoutes();
      const path = url.pathname.slice("/__mock".length) || "/";
      const method = event.request.method.toUpperCase();
      let bodyText = "";
      try {
        bodyText = await event.request.clone().text();
      } catch {}
      let body = bodyText;
      try {
        body = JSON.parse(bodyText);
      } catch {}
      for (const r of list) {
        if (!r.enabled) continue;
        if (r.method !== "ANY" && r.method !== method) continue;
        const params = match(r.path, path);
        if (!params) continue;
        if (r.delay) await new Promise((res) => setTimeout(res, Math.min(r.delay, 30000)));
        const ctx = { params, query: Object.fromEntries(url.searchParams), body, method, path };
        const headers = new Headers({ "Content-Type": r.contentType || "application/json", "X-Mocked-By": "alttab", "Access-Control-Allow-Origin": "*" });
        for (const [k, v] of Object.entries(r.headers || {})) headers.set(k, render(String(v), ctx));
        return new Response(r.status === 204 ? null : render(r.body || "", ctx), { status: r.status || 200, headers });
      }
      return new Response(JSON.stringify({ error: "No mock route matches", method, path }), { status: 404, headers: { "Content-Type": "application/json", "X-Mocked-By": "alttab" } });
    })(),
  );
});
