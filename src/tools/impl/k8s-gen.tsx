"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { utf8ToBase64, base64ToUtf8 } from "@/lib/bytes";
import { Button, CopyButton, DownloadButton, NumberInput, Pane, Segmented, Select, TextArea, TextInput, Toggle } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Kind = "deployment" | "service" | "ingress" | "configmap" | "secret";

function useYaml(obj: any) {
  const [out, setOut] = useState("");
  useEffect(() => {
    import("js-yaml").then((y) => setOut((Array.isArray(obj) ? obj : [obj]).map((o) => y.dump(o, { lineWidth: 200, noRefs: true })).join("---\n")));
  }, [obj]);
  return out;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-[12px] text-muted">{label}<div className="mt-1">{children}</div></label>;
}

function Deployment() {
  const [o, setO] = useState({ name: "web", ns: "", image: "ghcr.io/acme/web:1.4.2", replicas: 3, port: 8080, cpuReq: "100m", memReq: "128Mi", cpuLim: "500m", memLim: "512Mi", health: "/healthz", env: "NODE_ENV=production\nLOG_LEVEL=info", nonRoot: true, service: true, hpa: false });
  const set = (p: Partial<typeof o>) => setO({ ...o, ...p });
  const obj = useMemo(() => {
    const labels = { app: o.name };
    const meta = { name: o.name, ...(o.ns ? { namespace: o.ns } : {}), labels };
    const env = o.env.split("\n").filter((l) => l.includes("=")).map((l) => ({ name: l.slice(0, l.indexOf("=")), value: l.slice(l.indexOf("=") + 1) }));
    const probe = o.health ? { httpGet: { path: o.health, port: o.port } } : undefined;
    const docs: any[] = [{
      apiVersion: "apps/v1", kind: "Deployment", metadata: meta,
      spec: {
        replicas: o.replicas, selector: { matchLabels: labels },
        strategy: { type: "RollingUpdate", rollingUpdate: { maxSurge: 1, maxUnavailable: 0 } },
        template: {
          metadata: { labels },
          spec: {
            ...(o.nonRoot ? { securityContext: { runAsNonRoot: true, runAsUser: 10001, fsGroup: 10001 } } : {}),
            containers: [{
              name: o.name, image: o.image, imagePullPolicy: "IfNotPresent", ports: [{ containerPort: o.port, name: "http" }],
              ...(env.length ? { env } : {}),
              resources: { requests: { cpu: o.cpuReq, memory: o.memReq }, limits: { cpu: o.cpuLim, memory: o.memLim } },
              ...(probe ? { readinessProbe: { ...probe, initialDelaySeconds: 5, periodSeconds: 10 }, livenessProbe: { ...probe, initialDelaySeconds: 15, periodSeconds: 20 } } : {}),
              ...(o.nonRoot ? { securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ["ALL"] } } } : {}),
            }],
          },
        },
      },
    }];
    if (o.service) docs.push({ apiVersion: "v1", kind: "Service", metadata: meta, spec: { selector: labels, ports: [{ name: "http", port: 80, targetPort: "http" }] } });
    if (o.hpa) docs.push({ apiVersion: "autoscaling/v2", kind: "HorizontalPodAutoscaler", metadata: meta, spec: { scaleTargetRef: { apiVersion: "apps/v1", kind: "Deployment", name: o.name }, minReplicas: o.replicas, maxReplicas: o.replicas * 3, metrics: [{ type: "Resource", resource: { name: "cpu", target: { type: "Utilization", averageUtilization: 70 } } }] } });
    return docs;
  }, [o]);
  const yaml = useYaml(obj);
  return (
    <Layout yaml={yaml} file={`${o.name}.yaml`}>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Name"><TextInput value={o.name} onChange={(e) => set({ name: e.target.value })} className="w-full" /></Field>
        <Field label="Namespace"><TextInput value={o.ns} onChange={(e) => set({ ns: e.target.value })} placeholder="default" className="w-full" /></Field>
      </div>
      <Field label="Image"><TextInput value={o.image} onChange={(e) => set({ image: e.target.value })} className="w-full font-mono" /></Field>
      <div className="flex gap-2"><NumberInput label="Replicas" value={o.replicas} onChange={(v) => set({ replicas: v })} min={1} /><NumberInput label="Port" value={o.port} onChange={(v) => set({ port: v })} /></div>
      <div className="grid grid-cols-4 gap-2">{(["cpuReq", "memReq", "cpuLim", "memLim"] as const).map((k) => <Field key={k} label={{ cpuReq: "CPU req", memReq: "Mem req", cpuLim: "CPU limit", memLim: "Mem limit" }[k]}><TextInput value={o[k]} onChange={(e) => set({ [k]: e.target.value })} className="w-full font-mono" /></Field>)}</div>
      <Field label="Health path (blank = no probes)"><TextInput value={o.health} onChange={(e) => set({ health: e.target.value })} className="w-full font-mono" /></Field>
      <Field label="Environment (KEY=value per line)"><TextArea value={o.env} onChange={(e) => set({ env: e.target.value })} rows={3} className="rounded-lg border border-border" /></Field>
      <div className="flex flex-wrap gap-3"><Toggle checked={o.nonRoot} onChange={(v) => set({ nonRoot: v })} label="Hardened security context" /><Toggle checked={o.service} onChange={(v) => set({ service: v })} label="+ Service" /><Toggle checked={o.hpa} onChange={(v) => set({ hpa: v })} label="+ Autoscaler" /></div>
    </Layout>
  );
}

function Service() {
  const [o, setO] = useState({ name: "web", ns: "", type: "ClusterIP", selector: "app=web", ports: [{ name: "http", port: 80, target: 8080, nodePort: 0 }], external: "Cluster" });
  const set = (p: Partial<typeof o>) => setO({ ...o, ...p });
  const obj = useMemo(() => ({
    apiVersion: "v1", kind: "Service", metadata: { name: o.name, ...(o.ns ? { namespace: o.ns } : {}) },
    spec: { type: o.type, selector: Object.fromEntries(o.selector.split(",").map((s) => s.trim().split("=")).filter((x) => x.length === 2)), ports: o.ports.map((p) => ({ name: p.name, port: p.port, targetPort: p.target, protocol: "TCP", ...(o.type === "NodePort" && p.nodePort ? { nodePort: p.nodePort } : {}) })), ...(o.type === "LoadBalancer" ? { externalTrafficPolicy: o.external } : {}) },
  }), [o]);
  const yaml = useYaml(obj);
  return (
    <Layout yaml={yaml} file={`${o.name}-svc.yaml`}>
      <div className="grid grid-cols-2 gap-2"><Field label="Name"><TextInput value={o.name} onChange={(e) => set({ name: e.target.value })} className="w-full" /></Field><Field label="Namespace"><TextInput value={o.ns} onChange={(e) => set({ ns: e.target.value })} className="w-full" /></Field></div>
      <Segmented value={o.type} onChange={(type) => set({ type })} options={[["ClusterIP", "ClusterIP"], ["NodePort", "NodePort"], ["LoadBalancer", "LoadBalancer"], ["ExternalName", "ExternalName"]]} />
      <Field label="Selector (key=value, comma-separated)"><TextInput value={o.selector} onChange={(e) => set({ selector: e.target.value })} className="w-full font-mono" /></Field>
      {o.ports.map((p, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Field label="Name"><TextInput value={p.name} onChange={(e) => set({ ports: o.ports.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} className="w-20" /></Field>
          <NumberInput label="Port" value={p.port} onChange={(v) => set({ ports: o.ports.map((x, j) => (j === i ? { ...x, port: v } : x)) })} />
          <NumberInput label="Target" value={p.target} onChange={(v) => set({ ports: o.ports.map((x, j) => (j === i ? { ...x, target: v } : x)) })} />
          {o.type === "NodePort" && <NumberInput label="NodePort" value={p.nodePort} onChange={(v) => set({ ports: o.ports.map((x, j) => (j === i ? { ...x, nodePort: v } : x)) })} min={0} max={32767} />}
          <Button size="sm" variant="ghost" onClick={() => set({ ports: o.ports.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      ))}
      <Button size="sm" onClick={() => set({ ports: [...o.ports, { name: "metrics", port: 9090, target: 9090, nodePort: 0 }] })}><Plus className="h-3.5 w-3.5" /> Port</Button>
      {o.type === "LoadBalancer" && <Select label="externalTrafficPolicy" value={o.external} onChange={(external) => set({ external })} options={[["Cluster", "Cluster"], ["Local (keeps client IP)", "Local"]].map(([a, b]) => [b, a] as [string, string])} />}
    </Layout>
  );
}

function Ingress() {
  const [o, setO] = useState({ name: "web", ns: "", cls: "nginx", tls: true, issuer: "letsencrypt-prod", rules: [{ host: "app.example.com", path: "/", service: "web", port: 80 }, { host: "app.example.com", path: "/api", service: "api", port: 8080 }], redirect: true, bodySize: "10m" });
  const set = (p: Partial<typeof o>) => setO({ ...o, ...p });
  const obj = useMemo(() => {
    const hosts = Array.from(new Set(o.rules.map((r) => r.host)));
    const ann: Record<string, string> = {};
    if (o.tls && o.issuer) ann["cert-manager.io/cluster-issuer"] = o.issuer;
    if (o.cls === "nginx") {
      if (o.redirect) ann["nginx.ingress.kubernetes.io/ssl-redirect"] = "true";
      if (o.bodySize) ann["nginx.ingress.kubernetes.io/proxy-body-size"] = o.bodySize;
    }
    return {
      apiVersion: "networking.k8s.io/v1", kind: "Ingress", metadata: { name: o.name, ...(o.ns ? { namespace: o.ns } : {}), ...(Object.keys(ann).length ? { annotations: ann } : {}) },
      spec: {
        ingressClassName: o.cls,
        ...(o.tls ? { tls: [{ hosts, secretName: `${o.name}-tls` }] } : {}),
        rules: hosts.map((h) => ({ host: h, http: { paths: o.rules.filter((r) => r.host === h).map((r) => ({ path: r.path, pathType: "Prefix", backend: { service: { name: r.service, port: { number: r.port } } } })) } })),
      },
    };
  }, [o]);
  const yaml = useYaml(obj);
  const setR = (i: number, p: Partial<(typeof o.rules)[0]>) => set({ rules: o.rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  return (
    <Layout yaml={yaml} file={`${o.name}-ingress.yaml`}>
      <div className="grid grid-cols-3 gap-2"><Field label="Name"><TextInput value={o.name} onChange={(e) => set({ name: e.target.value })} className="w-full" /></Field><Field label="Namespace"><TextInput value={o.ns} onChange={(e) => set({ ns: e.target.value })} className="w-full" /></Field><Field label="Ingress class"><Select value={o.cls} onChange={(cls) => set({ cls })} options={[["nginx", "nginx"], ["traefik", "traefik"], ["alb", "AWS ALB"], ["gce", "GCE"], ["haproxy", "haproxy"]]} /></Field></div>
      {o.rules.map((r, i) => (
        <div key={i} className="grid grid-cols-[1.4fr_0.7fr_1fr_70px_auto] items-end gap-1.5">
          <Field label="Host"><TextInput value={r.host} onChange={(e) => setR(i, { host: e.target.value })} className="w-full font-mono" /></Field>
          <Field label="Path"><TextInput value={r.path} onChange={(e) => setR(i, { path: e.target.value })} className="w-full font-mono" /></Field>
          <Field label="Service"><TextInput value={r.service} onChange={(e) => setR(i, { service: e.target.value })} className="w-full font-mono" /></Field>
          <NumberInput label="Port" value={r.port} onChange={(v) => setR(i, { port: v })} className="w-full" />
          <Button size="sm" variant="ghost" onClick={() => set({ rules: o.rules.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      ))}
      <Button size="sm" onClick={() => set({ rules: [...o.rules, { host: o.rules[0]?.host ?? "example.com", path: "/", service: "svc", port: 80 }] })}><Plus className="h-3.5 w-3.5" /> Rule</Button>
      <div className="flex flex-wrap gap-3"><Toggle checked={o.tls} onChange={(tls) => set({ tls })} label="TLS (cert-manager)" />{o.cls === "nginx" && <Toggle checked={o.redirect} onChange={(redirect) => set({ redirect })} label="Force HTTPS" />}</div>
      {o.tls && <Field label="ClusterIssuer"><TextInput value={o.issuer} onChange={(e) => set({ issuer: e.target.value })} className="w-full" /></Field>}
    </Layout>
  );
}

function ConfigOrSecret({ secret }: { secret: boolean }) {
  const [name, setName] = useState(secret ? "app-secrets" : "app-config");
  const [ns, setNs] = useState("");
  const [text, setText] = useState(secret ? "DATABASE_PASSWORD=s3cr3t!\nSTRIPE_KEY=sk_live_abc123\nJWT_SECRET=change-me" : "LOG_LEVEL=info\nFEATURE_SEARCH=true\nAPI_URL=https://api.example.com");
  const [type, setType] = useState("Opaque");
  const [mode, setMode] = useState<"data" | "stringData">("data");
  const [decodeIn, setDecodeIn] = useState("");
  const pairs = text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]);
  const obj = useMemo(() => ({ apiVersion: "v1", kind: secret ? "Secret" : "ConfigMap", metadata: { name, ...(ns ? { namespace: ns } : {}) }, ...(secret ? { type } : {}), [secret && mode === "data" ? "data" : secret ? "stringData" : "data"]: Object.fromEntries(pairs.map(([k, v]) => [k, secret && mode === "data" ? utf8ToBase64(v) : v])) }), [name, ns, pairs, secret, type, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const yaml = useYaml(obj);
  const cli = `kubectl create ${secret ? "secret generic" : "configmap"} ${name}${ns ? ` -n ${ns}` : ""} ${pairs.map(([k, v]) => `--from-literal=${k}='${v}'`).join(" ")}`;
  return (
    <Layout yaml={yaml} file={`${name}.yaml`} extra={<Pane title="Or with kubectl" actions={<CopyButton text={cli} />}><pre className="overflow-x-auto p-3 font-mono text-[11.5px] whitespace-pre-wrap">{cli}</pre></Pane>}>
      <div className="grid grid-cols-2 gap-2"><Field label="Name"><TextInput value={name} onChange={(e) => setName(e.target.value)} className="w-full" /></Field><Field label="Namespace"><TextInput value={ns} onChange={(e) => setNs(e.target.value)} className="w-full" /></Field></div>
      {secret && <div className="flex flex-wrap gap-2"><Select value={type} onChange={setType} options={[["Opaque", "Opaque"], ["kubernetes.io/dockerconfigjson", "Docker registry"], ["kubernetes.io/tls", "TLS"], ["kubernetes.io/basic-auth", "Basic auth"]]} /><Segmented value={mode} onChange={setMode} options={[["data", "data (Base64)"], ["stringData", "stringData (plain)"]]} /></div>}
      <Field label=".env style KEY=value lines (paste your .env)"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={8} className="rounded-lg border border-border" /></Field>
      {secret && (
        <Field label="Decode a Base64 value from an existing Secret"><TextInput value={decodeIn} onChange={(e) => setDecodeIn(e.target.value)} className="w-full font-mono" placeholder="czNjcjN0IQ==" />{decodeIn && <p className="mt-1 font-mono text-[12px] text-fg">{(() => { try { return base64ToUtf8(decodeIn); } catch { return "(invalid Base64)"; } })()}</p>}</Field>
      )}
      {secret && <p className="text-[11.5px] text-faint">Base64 is encoding, not encryption. Don&apos;t commit Secrets to git; use Sealed Secrets, SOPS or an external secret store.</p>}
    </Layout>
  );
}

function Layout({ children, yaml, file, extra }: { children: React.ReactNode; yaml: string; file: string; extra?: React.ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-card">{children}</div>
      <div className="space-y-3">
        <Pane title={file} actions={<><CopyButton text={yaml} /><DownloadButton data={yaml} filename={file} /></>}><pre className="max-h-[640px] overflow-auto p-4 font-mono text-[12.5px]">{yaml}</pre></Pane>
        {extra}
      </div>
    </div>
  );
}

export default function K8sGen({ preset }: ToolProps) {
  const k = (preset?.kind as Kind) ?? "deployment";
  return k === "service" ? <Service /> : k === "ingress" ? <Ingress /> : k === "configmap" ? <ConfigOrSecret secret={false} /> : k === "secret" ? <ConfigOrSecret secret /> : <Deployment />;
}
