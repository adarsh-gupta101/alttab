"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { CopyButton, NumberInput, Pane, Segmented, Status, TextArea, Toggle } from "@/components/ui/kit";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"];

export default function Cors() {
  const [origins, setOrigins] = useState("https://app.example.com\nhttps://admin.example.com");
  const [any, setAny] = useState(false);
  const [methods, setMethods] = useState(["GET", "POST", "PUT", "DELETE", "OPTIONS"]);
  const [allowHeaders, setAllowHeaders] = useState("Content-Type, Authorization, X-Requested-With");
  const [expose, setExpose] = useState("X-Request-Id");
  const [creds, setCreds] = useState(true);
  const [maxAge, setMaxAge] = useState(600);
  const [target, setTarget] = useState<"headers" | "nginx" | "express" | "spring" | "fastapi" | "cloudflare">("headers");

  const list = origins.split(/\s+/).filter(Boolean);
  const problems: string[] = [];
  if (any && creds) problems.push("Access-Control-Allow-Origin: * cannot be combined with credentials. Browsers will reject the response.");
  if (list.some((o) => o.endsWith("/"))) problems.push("Origins must not have a trailing slash (https://a.com, not https://a.com/).");
  if (list.some((o) => !/^https?:\/\/[^/]+$/.test(o))) problems.push("Each origin must be scheme + host (+ port), e.g. https://app.example.com:8443.");

  const out = useMemo(() => {
    const m = methods.join(", ");
    const originHeader = any ? "*" : list[0] ?? "https://app.example.com";
    switch (target) {
      case "headers":
        return [`Access-Control-Allow-Origin: ${originHeader}`, ...(any ? [] : ["Vary: Origin"]), `Access-Control-Allow-Methods: ${m}`, `Access-Control-Allow-Headers: ${allowHeaders}`, ...(expose ? [`Access-Control-Expose-Headers: ${expose}`] : []), ...(creds ? ["Access-Control-Allow-Credentials: true"] : []), `Access-Control-Max-Age: ${maxAge}`].join("\n") + (any || list.length <= 1 ? "" : `\n\n# With several origins, echo back the request's Origin header only if it's in your list:\n# ${list.join(", ")}`);
      case "nginx":
        return `${any ? "" : `map $http_origin $cors_origin {\n    default "";\n${list.map((o) => `    "${o}" $http_origin;`).join("\n")}\n}\n\n`}server {\n    location /api/ {\n        add_header Access-Control-Allow-Origin ${any ? '"*"' : "$cors_origin"} always;\n        add_header Vary Origin always;\n        add_header Access-Control-Allow-Methods "${m}" always;\n        add_header Access-Control-Allow-Headers "${allowHeaders}" always;\n${expose ? `        add_header Access-Control-Expose-Headers "${expose}" always;\n` : ""}${creds ? '        add_header Access-Control-Allow-Credentials "true" always;\n' : ""}        add_header Access-Control-Max-Age ${maxAge} always;\n\n        if ($request_method = OPTIONS) {\n            return 204;\n        }\n        proxy_pass http://app:3000;\n    }\n}`;
      case "express":
        return `import cors from "cors";\n\napp.use(cors({\n  origin: ${any ? "true" : JSON.stringify(list)},\n  methods: ${JSON.stringify(methods)},\n  allowedHeaders: ${JSON.stringify(allowHeaders.split(/,\s*/))},\n${expose ? `  exposedHeaders: ${JSON.stringify(expose.split(/,\s*/))},\n` : ""}  credentials: ${creds},\n  maxAge: ${maxAge},\n}));`;
      case "spring":
        return `@Configuration\npublic class CorsConfig implements WebMvcConfigurer {\n  @Override\n  public void addCorsMappings(CorsRegistry registry) {\n    registry.addMapping("/api/**")\n        .${any ? 'allowedOriginPatterns("*")' : `allowedOrigins(${list.map((o) => `"${o}"`).join(", ")})`}\n        .allowedMethods(${methods.map((x) => `"${x}"`).join(", ")})\n        .allowedHeaders(${allowHeaders.split(/,\s*/).map((x) => `"${x}"`).join(", ")})\n${expose ? `        .exposedHeaders(${expose.split(/,\s*/).map((x) => `"${x}"`).join(", ")})\n` : ""}        .allowCredentials(${creds})\n        .maxAge(${maxAge});\n  }\n}`;
      case "fastapi":
        return `from fastapi.middleware.cors import CORSMiddleware\n\napp.add_middleware(\n    CORSMiddleware,\n    allow_origins=${any ? '["*"]' : JSON.stringify(list)},\n    allow_methods=${JSON.stringify(methods)},\n    allow_headers=${JSON.stringify(allowHeaders.split(/,\s*/))},\n${expose ? `    expose_headers=${JSON.stringify(expose.split(/,\s*/))},\n` : ""}    allow_credentials=${creds ? "True" : "False"},\n    max_age=${maxAge},\n)`;
      case "cloudflare":
        return `const ALLOWED = ${any ? "null" : JSON.stringify(list)};\n\nexport default {\n  async fetch(request, env) {\n    const origin = request.headers.get("Origin") ?? "";\n    const allow = ALLOWED === null ? "*" : ALLOWED.includes(origin) ? origin : "";\n    const cors = {\n      "Access-Control-Allow-Origin": allow,\n      "Vary": "Origin",\n      "Access-Control-Allow-Methods": "${m}",\n      "Access-Control-Allow-Headers": "${allowHeaders}",\n${creds ? '      "Access-Control-Allow-Credentials": "true",\n' : ""}      "Access-Control-Max-Age": "${maxAge}",\n    };\n    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });\n    const res = await fetch(request);\n    const out = new Response(res.body, res);\n    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);\n    return out;\n  },\n};`;
    }
  }, [target, any, list, methods, allowHeaders, expose, creds, maxAge]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <Toggle checked={any} onChange={setAny} label="Allow any origin (*)" />
        {!any && <label className="block"><span className="mb-1 block text-[12px] text-muted">Allowed origins (one per line)</span><TextArea value={origins} onChange={(e) => setOrigins(e.target.value)} rows={3} className="rounded-lg border border-border" /></label>}
        <div>
          <span className="mb-1 block text-[12px] text-muted">Methods</span>
          <div className="flex flex-wrap gap-1.5">{METHODS.map((m) => <button key={m} onClick={() => setMethods(methods.includes(m) ? methods.filter((x) => x !== m) : [...methods, m])} className={clsx("rounded-md border px-2 py-0.5 font-mono text-[12px]", methods.includes(m) ? "border-accent bg-accent-soft" : "border-border text-faint")}>{m}</button>)}</div>
        </div>
        <label className="block"><span className="mb-1 block text-[12px] text-muted">Allowed request headers</span><input value={allowHeaders} onChange={(e) => setAllowHeaders(e.target.value)} className="h-8 w-full rounded-lg border border-border bg-surface px-2 font-mono text-[12px]" /></label>
        <label className="block"><span className="mb-1 block text-[12px] text-muted">Exposed response headers</span><input value={expose} onChange={(e) => setExpose(e.target.value)} className="h-8 w-full rounded-lg border border-border bg-surface px-2 font-mono text-[12px]" /></label>
        <Toggle checked={creds} onChange={setCreds} label="Allow credentials (cookies, Authorization)" />
        <NumberInput label="Preflight cache (seconds)" value={maxAge} onChange={setMaxAge} min={0} max={86400} />
      </div>
      <div className="space-y-3">
        {problems.map((p) => <Status key={p} kind="error">{p}</Status>)}
        <Segmented value={target} onChange={setTarget} options={[["headers", "Raw headers"], ["nginx", "Nginx"], ["express", "Express"], ["spring", "Spring"], ["fastapi", "FastAPI"], ["cloudflare", "CF Worker"]]} />
        <Pane title="Configuration" actions={<CopyButton text={out} />}><pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed">{out}</pre></Pane>
      </div>
    </div>
  );
}
