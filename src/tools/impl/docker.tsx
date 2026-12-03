"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { tokenize } from "@/lib/curl";
import { NumberInput, TextInput, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const RUN = `docker run -d --name web \\
  -p 8080:80 -p 443:443 \\
  -e NODE_ENV=production -e "API_URL=https://api.example.com" \\
  -v $(pwd)/data:/var/lib/data -v logs:/var/log/app:ro \\
  --restart unless-stopped --network backend \\
  --memory 512m --cpus 1.5 \\
  --health-cmd "curl -f http://localhost/health || exit 1" --health-interval 30s \\
  -l app=web --user 1000:1000 -w /app \\
  nginx:1.27 nginx -g "daemon off;"`;

const COMPOSE = `services:
  web:
    image: ghcr.io/acme/web:1.4.2
    ports:
      - "8080:80"
    environment:
      NODE_ENV: production
      DATABASE_URL: postgres://app@db/app
    depends_on: [db]
    deploy:
      replicas: 3
      resources:
        limits: { cpus: "1", memory: 512M }
  db:
    image: postgres:16
    ports: ["5432:5432"]
    environment:
      POSTGRES_PASSWORD: secret
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata: {}`;

/* eslint-disable @typescript-eslint/no-explicit-any */

function runToCompose(cmd: string, version: boolean) {
  const t = tokenize(cmd.replace(/\$\(pwd\)/g, "."));
  let i = t.findIndex((x) => x === "run");
  if (t[0] !== "docker" || i < 0) throw new Error("Paste a command that starts with “docker run”.");
  const svc: Record<string, any> = {};
  const volumes = new Set<string>();
  const networks = new Set<string>();
  const takes = new Set(["-p", "--publish", "-e", "--env", "-v", "--volume", "--name", "--restart", "--network", "--net", "-l", "--label", "-u", "--user", "-w", "--workdir", "--memory", "-m", "--cpus", "--env-file", "--entrypoint", "--hostname", "-h", "--add-host", "--cap-add", "--cap-drop", "--health-cmd", "--health-interval", "--health-timeout", "--health-retries", "--log-driver", "--log-opt", "--dns", "--expose", "--ulimit", "--shm-size", "--platform", "--pid", "--ipc", "--device", "--tmpfs", "--mount", "--security-opt", "--sysctl", "--gpus", "--stop-signal"]);
  const flags = new Set(["-d", "--detach", "-i", "-t", "-it", "-ti", "--rm", "--privileged", "--init", "--read-only"]);
  i++;
  for (; i < t.length; i++) {
    let a = t[i];
    let v: string | undefined;
    if (a.startsWith("--") && a.includes("=")) [a, v] = [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)];
    if (!a.startsWith("-")) break;
    if (flags.has(a)) {
      if (a.includes("i") && a !== "--init" && a !== "--privileged" && a !== "--read-only") svc.stdin_open = true;
      if (a.includes("t") && !a.startsWith("--")) svc.tty = true;
      if (a === "--privileged") svc.privileged = true;
      if (a === "--init") svc.init = true;
      if (a === "--read-only") svc.read_only = true;
      continue;
    }
    if (!takes.has(a)) continue;
    const val = v ?? t[++i];
    const push = (k: string, x: unknown) => (svc[k] ??= []).push(x);
    switch (a) {
      case "-p": case "--publish": push("ports", val); break;
      case "-e": case "--env": { const [k, ...r] = val.split("="); (svc.environment ??= {})[k] = r.length ? r.join("=") : null; break; }
      case "--env-file": push("env_file", val); break;
      case "-v": case "--volume": { push("volumes", val); const src = val.split(":")[0]; if (!/^[./~]/.test(src)) volumes.add(src); break; }
      case "--mount": push("volumes", val); break;
      case "--name": svc.container_name = val; break;
      case "--restart": svc.restart = val; break;
      case "--network": case "--net": if (!["host", "bridge", "none"].includes(val)) networks.add(val); (svc.networks ??= []).push(val); if (val === "host") { delete svc.networks; svc.network_mode = "host"; } break;
      case "-l": case "--label": { const [k, ...r] = val.split("="); (svc.labels ??= {})[k] = r.join("="); break; }
      case "-u": case "--user": svc.user = val; break;
      case "-w": case "--workdir": svc.working_dir = val; break;
      case "-h": case "--hostname": svc.hostname = val; break;
      case "--entrypoint": svc.entrypoint = val; break;
      case "-m": case "--memory": ((svc.deploy ??= {}).resources ??= { limits: {} }).limits.memory = val; break;
      case "--cpus": ((svc.deploy ??= {}).resources ??= { limits: {} }).limits.cpus = val; break;
      case "--add-host": push("extra_hosts", val); break;
      case "--cap-add": push("cap_add", val); break;
      case "--cap-drop": push("cap_drop", val); break;
      case "--dns": push("dns", val); break;
      case "--expose": push("expose", val); break;
      case "--device": push("devices", val); break;
      case "--tmpfs": push("tmpfs", val); break;
      case "--security-opt": push("security_opt", val); break;
      case "--shm-size": svc.shm_size = val; break;
      case "--platform": svc.platform = val; break;
      case "--stop-signal": svc.stop_signal = val; break;
      case "--log-driver": (svc.logging ??= {}).driver = val; break;
      case "--log-opt": { const [k, ...r] = val.split("="); ((svc.logging ??= {}).options ??= {})[k] = r.join("="); break; }
      case "--health-cmd": (svc.healthcheck ??= {}).test = ["CMD-SHELL", val]; break;
      case "--health-interval": (svc.healthcheck ??= {}).interval = val; break;
      case "--health-timeout": (svc.healthcheck ??= {}).timeout = val; break;
      case "--health-retries": (svc.healthcheck ??= {}).retries = Number(val); break;
      case "--sysctl": { const [k, ...r] = val.split("="); (svc.sysctls ??= {})[k] = r.join("="); break; }
      case "--gpus": svc.deploy = { ...(svc.deploy ?? {}), resources: { ...(svc.deploy?.resources ?? {}), reservations: { devices: [{ driver: "nvidia", count: val === "all" ? "all" : Number(val) || 1, capabilities: ["gpu"] }] } } }; break;
    }
  }
  const image = t[i];
  if (!image) throw new Error("No image found after the options.");
  const ordered: Record<string, any> = { image, ...svc };
  const rest = t.slice(i + 1);
  if (rest.length) ordered.command = rest;
  const name = (svc.container_name ?? image.split("/").pop()!.split(":")[0]).replace(/[^\w-]/g, "-");
  const doc: Record<string, any> = {};
  if (version) doc.version = "3.9";
  doc.services = { [name]: ordered };
  if (volumes.size) doc.volumes = Object.fromEntries([...volumes].map((v) => [v, {}]));
  if (networks.size) doc.networks = Object.fromEntries([...networks].map((n) => [n, { external: true }]));
  return doc;
}

function composeToK8s(c: any, opts: { ns: string; ingressHost: string }) {
  const out: any[] = [];
  const meta = (name: string) => ({ name, ...(opts.ns ? { namespace: opts.ns } : {}), labels: { app: name } });
  for (const [name, s] of Object.entries<any>(c.services ?? {})) {
    const ports = (s.ports ?? []).map((p: any) => {
      const str = typeof p === "object" ? `${p.published ?? p.target}:${p.target}` : String(p);
      const parts = str.split("/")[0].split(":");
      return { container: Number(parts[parts.length - 1]), service: Number(parts.length > 1 ? parts[parts.length - 2] : parts[0]) };
    });
    const env = Array.isArray(s.environment)
      ? s.environment.map((e: string) => { const [k, ...r] = e.split("="); return { name: k, value: r.join("=") }; })
      : Object.entries(s.environment ?? {}).map(([k, v]) => ({ name: k, value: String(v ?? "") }));
    const lim = s.deploy?.resources?.limits;
    const vols = (s.volumes ?? []).map((v: any, i: number) => {
      const [src, dst] = String(typeof v === "object" ? `${v.source}:${v.target}` : v).split(":");
      return { name: `${name}-vol-${i}`, src, dst, named: !/^[./~]/.test(src) };
    });
    const container: any = { name, image: s.image ?? `${name}:latest`, ...(s.command ? { args: Array.isArray(s.command) ? s.command : String(s.command).split(" ") } : {}), ...(ports.length ? { ports: ports.map((p: any) => ({ containerPort: p.container })) } : {}), ...(env.length ? { env } : {}) };
    if (lim) container.resources = { limits: { ...(lim.cpus ? { cpu: String(lim.cpus) } : {}), ...(lim.memory ? { memory: String(lim.memory).replace(/M$/, "Mi").replace(/G$/, "Gi") } : {}) } };
    if (vols.length) container.volumeMounts = vols.map((v: any) => ({ name: v.name, mountPath: v.dst }));
    out.push({
      apiVersion: "apps/v1",
      kind: "Deployment",
      metadata: meta(name),
      spec: {
        replicas: s.deploy?.replicas ?? 1,
        selector: { matchLabels: { app: name } },
        template: {
          metadata: { labels: { app: name } },
          spec: { containers: [container], ...(vols.length ? { volumes: vols.map((v: any) => (v.named ? { name: v.name, persistentVolumeClaim: { claimName: v.src } } : { name: v.name, hostPath: { path: v.src } })) } : {}) },
        },
      },
    });
    for (const v of vols.filter((x: any) => x.named)) out.push({ apiVersion: "v1", kind: "PersistentVolumeClaim", metadata: meta(v.src), spec: { accessModes: ["ReadWriteOnce"], resources: { requests: { storage: "1Gi" } } } });
    if (ports.length) {
      out.push({ apiVersion: "v1", kind: "Service", metadata: meta(name), spec: { selector: { app: name }, ports: ports.map((p: any) => ({ name: `p${p.service}`, port: p.service, targetPort: p.container })) } });
      if (opts.ingressHost && [80, 8080, 3000].includes(ports[0].container))
        out.push({ apiVersion: "networking.k8s.io/v1", kind: "Ingress", metadata: meta(name), spec: { rules: [{ host: opts.ingressHost, http: { paths: [{ path: "/", pathType: "Prefix", backend: { service: { name, port: { number: ports[0].service } } } }] } }] } });
    }
  }
  return out;
}

export default function Docker({ preset }: ToolProps) {
  const mode = (preset?.mode as string) ?? "run-compose";
  const [version, setVersion] = useState(false);
  const [ns, setNs] = useState("");
  const [host, setHost] = useState("");
  const [replicas, setReplicas] = useState(0);

  const run = useCallback(
    async (input: string) => {
      const yaml = await import("js-yaml");
      if (mode === "run-compose") {
        const cmds = input.split(/\n(?=\s*docker\s+run)/).filter((s) => s.trim());
        const docs = cmds.map((c) => runToCompose(c, version));
        const merged = docs.reduce((a, d) => ({ ...a, ...d, services: { ...(a.services ?? {}), ...d.services }, ...(d.volumes || a.volumes ? { volumes: { ...(a.volumes ?? {}), ...(d.volumes ?? {}) } } : {}), ...(d.networks || a.networks ? { networks: { ...(a.networks ?? {}), ...(d.networks ?? {}) } } : {}) }), {} as any);
        return { output: yaml.dump(merged, { lineWidth: 200, noRefs: true }) };
      }
      const c = yaml.load(input) as any;
      if (!c?.services) throw new Error("No services: block found in the compose file.");
      const res = composeToK8s(c, { ns, ingressHost: host });
      if (replicas > 0) res.filter((r) => r.kind === "Deployment").forEach((r) => (r.spec.replicas = replicas));
      return { output: res.map((r) => yaml.dump(r, { lineWidth: 200, noRefs: true })).join("---\n"), note: { kind: "ok" as const, text: `${res.length} Kubernetes objects: ${Array.from(new Set(res.map((r) => r.kind))).join(", ")}` } };
    },
    [mode, version, ns, host, replicas],
  );

  return (
    <Transform
      id={`docker:${mode}`}
      sample={mode === "run-compose" ? RUN : COMPOSE}
      run={run}
      inputLang={mode === "run-compose" ? "text" : "yaml"}
      outputLang="yaml"
      inputTitle={mode === "run-compose" ? "docker run command(s)" : "docker-compose.yml"}
      outputTitle={mode === "run-compose" ? "docker-compose.yml" : "Kubernetes manifests"}
      downloadName={mode === "run-compose" ? "docker-compose.yml" : "k8s.yaml"}
      wrap={mode === "run-compose"}
      options={
        mode === "run-compose" ? (
          <Toggle checked={version} onChange={setVersion} label='Include legacy "version:" key' />
        ) : (
          <>
            <label className="flex items-center gap-2"><span className="text-[12px] font-medium text-muted">Namespace</span><TextInput value={ns} onChange={(e) => setNs(e.target.value)} className="w-32" placeholder="default" /></label>
            <label className="flex items-center gap-2"><span className="text-[12px] font-medium text-muted">Ingress host</span><TextInput value={host} onChange={(e) => setHost(e.target.value)} className="w-44" placeholder="app.example.com" /></label>
            <NumberInput label="Override replicas" value={replicas} onChange={setReplicas} min={0} />
          </>
        )
      }
    />
  );
}
