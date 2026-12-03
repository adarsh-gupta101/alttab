"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { Button, CopyButton, DownloadButton, NumberInput, Pane, Select, TextArea, TextInput, Toggle } from "@/components/ui/kit";

function Out({ title, text, file, children }: { title: string; text: string; file: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">{children}</div>
      <Pane title={title} actions={<><CopyButton text={text} /><DownloadButton data={text} filename={file} /></>}><pre className="max-h-[680px] overflow-auto p-4 font-mono text-[12.5px] leading-relaxed">{text}</pre></Pane>
    </div>
  );
}
const F = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block text-[12px] text-muted">{label}<div className="mt-1">{children}</div></label>;

function Nginx() {
  const [o, setO] = useState({ domain: "example.com", www: true, mode: "proxy", upstream: "127.0.0.1:3000", root: "/var/www/example", ssl: true, http2: true, gzip: true, cache: true, ws: true, spa: true, rate: false, hsts: true, maxBody: "20m", lb: "" });
  const set = (p: Partial<typeof o>) => setO({ ...o, ...p });
  const conf = useMemo(() => {
    const names = o.www ? `${o.domain} www.${o.domain}` : o.domain;
    const L: string[] = [];
    const ups = o.lb.split(/[\s,]+/).filter(Boolean);
    if (o.mode === "proxy" && ups.length) L.push(`upstream app_backend {\n    least_conn;\n${[o.upstream, ...ups].map((u) => `    server ${u};`).join("\n")}\n    keepalive 32;\n}\n`);
    if (o.rate) L.push(`limit_req_zone $binary_remote_addr zone=req_limit:10m rate=10r/s;\n`);
    if (o.ssl) L.push(`server {\n    listen 80;\n    listen [::]:80;\n    server_name ${names};\n\n    location /.well-known/acme-challenge/ { root /var/www/certbot; }\n    location / { return 301 https://${o.domain}$request_uri; }\n}\n`);
    L.push(`server {\n    listen ${o.ssl ? `443 ssl${o.http2 ? "" : ""}` : "80"};\n    listen [::]:${o.ssl ? "443 ssl" : "80"};${o.ssl && o.http2 ? "\n    http2 on;" : ""}\n    server_name ${names};`);
    if (o.ssl) L.push(`\n    ssl_certificate     /etc/letsencrypt/live/${o.domain}/fullchain.pem;\n    ssl_certificate_key /etc/letsencrypt/live/${o.domain}/privkey.pem;\n    ssl_protocols TLSv1.2 TLSv1.3;\n    ssl_session_cache shared:SSL:10m;\n    ssl_session_timeout 1d;`);
    L.push(`\n    client_max_body_size ${o.maxBody};\n\n    add_header X-Content-Type-Options "nosniff" always;\n    add_header Referrer-Policy "strict-origin-when-cross-origin" always;\n    add_header X-Frame-Options "SAMEORIGIN" always;${o.ssl && o.hsts ? '\n    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;' : ""}`);
    if (o.gzip) L.push(`\n    gzip on;\n    gzip_vary on;\n    gzip_comp_level 5;\n    gzip_min_length 1024;\n    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;`);
    if (o.mode === "proxy") {
      L.push(`\n    location / {${o.rate ? "\n        limit_req zone=req_limit burst=20 nodelay;" : ""}\n        proxy_pass http://${ups.length ? "app_backend" : o.upstream};\n        proxy_http_version 1.1;\n        proxy_set_header Host $host;\n        proxy_set_header X-Real-IP $remote_addr;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n        proxy_set_header X-Forwarded-Proto $scheme;${o.ws ? '\n        proxy_set_header Upgrade $http_upgrade;\n        proxy_set_header Connection "upgrade";' : ""}\n        proxy_read_timeout 60s;\n    }`);
      if (o.cache) L.push(`\n    location ~* \\.(js|css|png|jpg|jpeg|gif|svg|webp|avif|woff2?)$ {\n        proxy_pass http://${ups.length ? "app_backend" : o.upstream};\n        expires 30d;\n        add_header Cache-Control "public, immutable";\n    }`);
    } else {
      L.push(`\n    root ${o.root};\n    index index.html;\n\n    location / {\n        try_files $uri $uri/ ${o.spa ? "/index.html" : "=404"};\n    }`);
      if (o.cache) L.push(`\n    location ~* \\.(js|css|png|jpg|jpeg|gif|svg|webp|avif|woff2?)$ {\n        expires 1y;\n        add_header Cache-Control "public, immutable";\n        access_log off;\n    }`);
    }
    L.push(`\n    location ~ /\\. { deny all; }\n}`);
    return L.join("\n") + "\n";
  }, [o]);
  return (
    <Out title={`/etc/nginx/sites-available/${o.domain}`} text={conf} file={`${o.domain}.conf`}>
      <F label="Domain"><TextInput value={o.domain} onChange={(e) => set({ domain: e.target.value })} className="w-full" /></F>
      <Select label="Mode" value={o.mode} onChange={(mode) => set({ mode })} options={[["proxy", "Reverse proxy to an app"], ["static", "Static site / SPA"]]} />
      {o.mode === "proxy" ? (
        <>
          <F label="Upstream"><TextInput value={o.upstream} onChange={(e) => set({ upstream: e.target.value })} className="w-full font-mono" /></F>
          <F label="Extra backends for load balancing (optional)"><TextInput value={o.lb} onChange={(e) => set({ lb: e.target.value })} placeholder="10.0.0.2:3000, 10.0.0.3:3000" className="w-full font-mono" /></F>
        </>
      ) : <F label="Document root"><TextInput value={o.root} onChange={(e) => set({ root: e.target.value })} className="w-full font-mono" /></F>}
      <F label="Max upload size"><TextInput value={o.maxBody} onChange={(e) => set({ maxBody: e.target.value })} className="w-24" /></F>
      <div className="grid grid-cols-2 gap-2">
        <Toggle checked={o.www} onChange={(www) => set({ www })} label="Include www." />
        <Toggle checked={o.ssl} onChange={(ssl) => set({ ssl })} label="HTTPS (Let's Encrypt)" />
        {o.ssl && <Toggle checked={o.http2} onChange={(http2) => set({ http2 })} label="HTTP/2" />}
        {o.ssl && <Toggle checked={o.hsts} onChange={(hsts) => set({ hsts })} label="HSTS" />}
        <Toggle checked={o.gzip} onChange={(gzip) => set({ gzip })} label="Gzip" />
        <Toggle checked={o.cache} onChange={(cache) => set({ cache })} label="Cache static assets" />
        {o.mode === "proxy" && <Toggle checked={o.ws} onChange={(ws) => set({ ws })} label="WebSockets" />}
        {o.mode === "proxy" && <Toggle checked={o.rate} onChange={(rate) => set({ rate })} label="Rate limit 10 r/s" />}
        {o.mode === "static" && <Toggle checked={o.spa} onChange={(spa) => set({ spa })} label="SPA fallback" />}
      </div>
      <p className="text-[11.5px] text-faint">Test with <code>sudo nginx -t</code> and reload with <code>sudo systemctl reload nginx</code>. Get certificates with <code>certbot --nginx -d {o.domain}</code>.</p>
    </Out>
  );
}

function Htaccess() {
  const [o, setO] = useState({ https: true, www: "non-www", spa: false, gzip: true, cache: true, cors: false, hideIndex: true, security: true, block: "", redirects: "/old-page /new-page\n/blog/2023/* /blog/$1", maintenance: false, ip: "" });
  const set = (p: Partial<typeof o>) => setO({ ...o, ...p });
  const text = useMemo(() => {
    const L = ["# Generated by alttab", "Options -MultiViews", ...(o.hideIndex ? ["Options -Indexes"] : []), "RewriteEngine On", ""];
    if (o.maintenance) L.push("# Maintenance mode", ...(o.ip ? [`RewriteCond %{REMOTE_ADDR} !^${o.ip.replace(/\./g, "\\.")}$`] : []), "RewriteCond %{REQUEST_URI} !^/maintenance\\.html$", "RewriteRule ^ /maintenance.html [R=503,L]", "ErrorDocument 503 /maintenance.html", "");
    if (o.https) L.push("# Force HTTPS", "RewriteCond %{HTTPS} off", "RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]", "");
    if (o.www === "non-www") L.push("# Remove www", "RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]", "RewriteRule ^ https://%1%{REQUEST_URI} [L,R=301]", "");
    if (o.www === "www") L.push("# Add www", "RewriteCond %{HTTP_HOST} !^www\\. [NC]", "RewriteRule ^ https://www.%{HTTP_HOST}%{REQUEST_URI} [L,R=301]", "");
    const reds = o.redirects.split("\n").map((l) => l.trim().split(/\s+/)).filter((p) => p.length === 2);
    if (reds.length) L.push("# Redirects", ...reds.map(([from, to]) => (from.includes("*") ? `RewriteRule ^${from.replace(/^\//, "").replace(/\*/g, "(.*)")}$ ${to} [R=301,L]` : `Redirect 301 ${from} ${to}`)), "");
    if (o.block) L.push("# Block IPs", "<RequireAll>", "  Require all granted", ...o.block.split(/[\s,]+/).filter(Boolean).map((ip) => `  Require not ip ${ip}`), "</RequireAll>", "");
    if (o.spa) L.push("# SPA fallback", "RewriteCond %{REQUEST_FILENAME} !-f", "RewriteCond %{REQUEST_FILENAME} !-d", "RewriteRule ^ index.html [L]", "");
    if (o.security) L.push("# Security headers", "<IfModule mod_headers.c>", '  Header always set X-Content-Type-Options "nosniff"', '  Header always set X-Frame-Options "SAMEORIGIN"', '  Header always set Referrer-Policy "strict-origin-when-cross-origin"', ...(o.https ? ['  Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"'] : []), "</IfModule>", "", "<FilesMatch \"^\\.\">", "  Require all denied", "</FilesMatch>", "");
    if (o.cors) L.push("<IfModule mod_headers.c>", '  Header set Access-Control-Allow-Origin "*"', "</IfModule>", "");
    if (o.gzip) L.push("# Compression", "<IfModule mod_deflate.c>", "  AddOutputFilterByType DEFLATE text/html text/plain text/css application/javascript application/json image/svg+xml", "</IfModule>", "");
    if (o.cache) L.push("# Browser caching", "<IfModule mod_expires.c>", "  ExpiresActive On", '  ExpiresByType text/css "access plus 1 year"', '  ExpiresByType application/javascript "access plus 1 year"', '  ExpiresByType image/webp "access plus 1 year"', '  ExpiresByType image/png "access plus 1 year"', '  ExpiresByType image/svg+xml "access plus 1 year"', '  ExpiresByType font/woff2 "access plus 1 year"', '  ExpiresByType text/html "access plus 0 seconds"', "</IfModule>", "");
    return L.join("\n");
  }, [o]);
  return (
    <Out title=".htaccess" text={text} file=".htaccess">
      <Toggle checked={o.https} onChange={(https) => set({ https })} label="Force HTTPS" />
      <Select label="www" value={o.www} onChange={(www) => set({ www })} options={[["non-www", "Redirect www → non-www"], ["www", "Redirect non-www → www"], ["none", "Leave as is"]]} />
      <F label="301 redirects (from to, one per line; * = wildcard)"><TextArea value={o.redirects} onChange={(e) => set({ redirects: e.target.value })} rows={4} className="rounded-lg border border-border" /></F>
      <F label="Block IPs"><TextInput value={o.block} onChange={(e) => set({ block: e.target.value })} placeholder="203.0.113.5 198.51.100.0/24" className="w-full font-mono" /></F>
      <div className="grid grid-cols-2 gap-2">
        <Toggle checked={o.spa} onChange={(spa) => set({ spa })} label="SPA fallback" />
        <Toggle checked={o.security} onChange={(security) => set({ security })} label="Security headers" />
        <Toggle checked={o.gzip} onChange={(gzip) => set({ gzip })} label="Compression" />
        <Toggle checked={o.cache} onChange={(cache) => set({ cache })} label="Cache headers" />
        <Toggle checked={o.hideIndex} onChange={(hideIndex) => set({ hideIndex })} label="Disable directory listing" />
        <Toggle checked={o.cors} onChange={(cors) => set({ cors })} label="CORS *" />
        <Toggle checked={o.maintenance} onChange={(maintenance) => set({ maintenance })} label="Maintenance mode" />
      </div>
      {o.maintenance && <F label="Your IP (still sees the site)"><TextInput value={o.ip} onChange={(e) => set({ ip: e.target.value })} className="w-full font-mono" /></F>}
    </Out>
  );
}

function Systemd() {
  const [o, setO] = useState({ name: "myapp", desc: "My web application", exec: "/usr/bin/node /opt/myapp/server.js", dir: "/opt/myapp", user: "myapp", type: "simple", restart: "on-failure", env: "NODE_ENV=production\nPORT=3000", envFile: "", after: "network-online.target", harden: true, limit: "", timer: false, onCalendar: "*-*-* 03:00:00" });
  const set = (p: Partial<typeof o>) => setO({ ...o, ...p });
  const unit = useMemo(() => {
    const L = ["[Unit]", `Description=${o.desc}`, `After=${o.after}`, `Wants=${o.after}`, "", "[Service]", `Type=${o.timer ? "oneshot" : o.type}`, `User=${o.user}`, `Group=${o.user}`, `WorkingDirectory=${o.dir}`, `ExecStart=${o.exec}`];
    o.env.split("\n").filter((l) => l.includes("=")).forEach((l) => L.push(`Environment=${l.trim()}`));
    if (o.envFile) L.push(`EnvironmentFile=${o.envFile}`);
    if (!o.timer) L.push(`Restart=${o.restart}`, "RestartSec=5");
    if (o.limit) L.push(`MemoryMax=${o.limit}`);
    L.push("StandardOutput=journal", "StandardError=journal");
    if (o.harden) L.push("", "# Hardening", "NoNewPrivileges=true", "PrivateTmp=true", "ProtectSystem=strict", "ProtectHome=true", `ReadWritePaths=${o.dir}`, "ProtectKernelTunables=true", "ProtectKernelModules=true", "ProtectControlGroups=true", "RestrictSUIDSGID=true", "LockPersonality=true");
    if (!o.timer) L.push("", "[Install]", "WantedBy=multi-user.target");
    return L.join("\n") + "\n";
  }, [o]);
  const timer = `[Unit]\nDescription=Run ${o.name} on a schedule\n\n[Timer]\nOnCalendar=${o.onCalendar}\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n`;
  const cmds = `sudo useradd --system --no-create-home --shell /usr/sbin/nologin ${o.user}\nsudo cp ${o.name}.service${o.timer ? ` ${o.name}.timer` : ""} /etc/systemd/system/\nsudo systemctl daemon-reload\nsudo systemctl enable --now ${o.name}.${o.timer ? "timer" : "service"}\njournalctl -u ${o.name} -f`;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">
        <div className="grid grid-cols-2 gap-2"><F label="Name"><TextInput value={o.name} onChange={(e) => set({ name: e.target.value })} className="w-full" /></F><F label="Run as user"><TextInput value={o.user} onChange={(e) => set({ user: e.target.value })} className="w-full" /></F></div>
        <F label="Description"><TextInput value={o.desc} onChange={(e) => set({ desc: e.target.value })} className="w-full" /></F>
        <F label="ExecStart (absolute path)"><TextInput value={o.exec} onChange={(e) => set({ exec: e.target.value })} className="w-full font-mono" /></F>
        <F label="Working directory"><TextInput value={o.dir} onChange={(e) => set({ dir: e.target.value })} className="w-full font-mono" /></F>
        <div className="flex flex-wrap gap-2"><Select label="Type" value={o.type} onChange={(type) => set({ type })} options={["simple", "exec", "forking", "notify", "oneshot"].map((x) => [x, x] as [string, string])} /><Select label="Restart" value={o.restart} onChange={(restart) => set({ restart })} options={["on-failure", "always", "no"].map((x) => [x, x] as [string, string])} /></div>
        <F label="Environment"><TextArea value={o.env} onChange={(e) => set({ env: e.target.value })} rows={3} className="rounded-lg border border-border" /></F>
        <div className="grid grid-cols-2 gap-2"><F label="EnvironmentFile"><TextInput value={o.envFile} onChange={(e) => set({ envFile: e.target.value })} placeholder="/etc/myapp.env" className="w-full font-mono" /></F><F label="MemoryMax"><TextInput value={o.limit} onChange={(e) => set({ limit: e.target.value })} placeholder="512M" className="w-full" /></F></div>
        <Toggle checked={o.harden} onChange={(harden) => set({ harden })} label="Sandbox / hardening options" />
        <Toggle checked={o.timer} onChange={(timer) => set({ timer })} label="Run on a schedule (.timer)" />
        {o.timer && <F label="OnCalendar"><TextInput value={o.onCalendar} onChange={(e) => set({ onCalendar: e.target.value })} className="w-full font-mono" /></F>}
      </div>
      <div className="space-y-3">
        <Pane title={`${o.name}.service`} actions={<><CopyButton text={unit} /><DownloadButton data={unit} filename={`${o.name}.service`} /></>}><pre className="p-4 font-mono text-[12.5px]">{unit}</pre></Pane>
        {o.timer && <Pane title={`${o.name}.timer`} actions={<CopyButton text={timer} />}><pre className="p-4 font-mono text-[12.5px]">{timer}</pre></Pane>}
        <Pane title="Install" actions={<CopyButton text={cmds} />}><pre className="p-4 font-mono text-[12px]">{cmds}</pre></Pane>
      </div>
    </div>
  );
}

interface Host { alias: string; host: string; user: string; port: number; key: string; jump: string; forward: string }
function Ssh() {
  const [hosts, setHosts] = useState<Host[]>([{ alias: "prod", host: "203.0.113.10", user: "deploy", port: 22, key: "~/.ssh/id_ed25519", jump: "bastion", forward: "" }, { alias: "bastion", host: "bastion.example.com", user: "ec2-user", port: 22, key: "~/.ssh/aws.pem", jump: "", forward: "" }, { alias: "github.com", host: "github.com", user: "git", port: 22, key: "~/.ssh/id_ed25519_github", jump: "", forward: "" }]);
  const [keepAlive, setKeepAlive] = useState(true);
  const [mux, setMux] = useState(true);
  const set = (i: number, p: Partial<Host>) => setHosts(hosts.map((h, j) => (j === i ? { ...h, ...p } : h)));
  const text = [
    "Host *",
    "    AddKeysToAgent yes",
    "    IdentitiesOnly yes",
    ...(keepAlive ? ["    ServerAliveInterval 60", "    ServerAliveCountMax 3"] : []),
    ...(mux ? ["    ControlMaster auto", "    ControlPath ~/.ssh/cm-%r@%h:%p", "    ControlPersist 10m"] : []),
    "",
    ...hosts.flatMap((h) => [`Host ${h.alias}`, `    HostName ${h.host}`, ...(h.user ? [`    User ${h.user}`] : []), ...(h.port !== 22 ? [`    Port ${h.port}`] : []), ...(h.key ? [`    IdentityFile ${h.key}`] : []), ...(h.jump ? [`    ProxyJump ${h.jump}`] : []), ...(h.forward ? [`    LocalForward ${h.forward}`] : []), ""]),
  ].join("\n");
  return (
    <Out title="~/.ssh/config" text={text} file="config">
      {hosts.map((h, i) => (
        <div key={i} className="space-y-1.5 rounded-lg border border-border p-2.5">
          <div className="grid grid-cols-[1fr_1.4fr_auto] gap-1.5"><TextInput value={h.alias} onChange={(e) => set(i, { alias: e.target.value })} placeholder="alias" className="font-mono" /><TextInput value={h.host} onChange={(e) => set(i, { host: e.target.value })} placeholder="hostname or IP" className="font-mono" /><Button size="sm" variant="ghost" onClick={() => setHosts(hosts.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button></div>
          <div className="grid grid-cols-[1fr_70px_1.4fr] gap-1.5"><TextInput value={h.user} onChange={(e) => set(i, { user: e.target.value })} placeholder="user" /><NumberInput value={h.port} onChange={(v) => set(i, { port: v })} className="w-full" /><TextInput value={h.key} onChange={(e) => set(i, { key: e.target.value })} placeholder="IdentityFile" className="font-mono" /></div>
          <div className="grid grid-cols-2 gap-1.5"><TextInput value={h.jump} onChange={(e) => set(i, { jump: e.target.value })} placeholder="ProxyJump (bastion alias)" /><TextInput value={h.forward} onChange={(e) => set(i, { forward: e.target.value })} placeholder="LocalForward 5432 db:5432" className="font-mono" /></div>
        </div>
      ))}
      <Button size="sm" onClick={() => setHosts([...hosts, { alias: "new", host: "", user: "", port: 22, key: "", jump: "", forward: "" }])}><Plus className="h-3.5 w-3.5" /> Host</Button>
      <Toggle checked={keepAlive} onChange={setKeepAlive} label="Keep-alive (avoid dropped sessions)" />
      <Toggle checked={mux} onChange={setMux} label="Connection multiplexing (faster reconnects)" />
      <p className="text-[11.5px] text-faint">Then connect with just <code>ssh {hosts[0]?.alias}</code>. Make sure the file is chmod 600.</p>
    </Out>
  );
}

export default function ServerConfig({ preset }: ToolProps) {
  const k = preset?.kind as string;
  return k === "htaccess" ? <Htaccess /> : k === "systemd" ? <Systemd /> : k === "ssh" ? <Ssh /> : <Nginx />;
}
