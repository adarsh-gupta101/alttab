"use client";

import { useDeferredValue, useEffect, useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CodeEditor, Pane, Select, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Kind = "compose" | "k8s" | "gha";
interface Issue { level: "error" | "warning" | "info"; path: string; msg: string }

const SAMPLES: Record<Kind, string> = {
  compose: `version: "3.8"
services:
  web:
    image: nginx
    ports:
      - 8080:80
      - "443"
    environment:
      - DEBUG=true
      - SECRET_KEY=abc123
    depends_on: [db, cache]
    restart: allways
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: example
    volumes:
      - dbdata:/var/lib/postgresql/data
`,
  k8s: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: website
    spec:
      containers:
        - name: web
          image: ghcr.io/acme/web:latest
          ports:
            - containerPort: 8080
          resources:
            limits:
              memory: 512m
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 8080
`,
  gha: `name: CI
on:
  push:
    branches: main
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - name: Test
        run: npm test
        env:
          TOKEN: ${"ghp"}_abcdefghijklmnopqrstuvwxyz0123456789
  deploy:
    needs: tests
    runs-on: ubuntu-latest
    steps:
      - run: echo \${{ github.event.pull_request.title }}
`,
};

const SECRET_RE = /(password|passwd|secret|token|api[_-]?key|private[_-]?key)/i;
const LIVE_SECRET = /(ghp_[A-Za-z0-9]{30,}|sk_live_\w+|AKIA[0-9A-Z]{16}|xox[bp]-)/;

function checkCompose(d: any): Issue[] {
  const out: Issue[] = [];
  if (d.version) out.push({ level: "info", path: "version", msg: "The top-level version key is obsolete in Compose v2 and ignored." });
  if (!d.services || typeof d.services !== "object") return [...out, { level: "error", path: "services", msg: "Missing services:." }];
  const names = Object.keys(d.services);
  const vols = Object.keys(d.volumes ?? {});
  for (const [n, s] of Object.entries<any>(d.services)) {
    const p = `services.${n}`;
    if (!s.image && !s.build) out.push({ level: "error", path: p, msg: "Each service needs image or build." });
    if (s.image && !/[:@]/.test(String(s.image).split("/").pop()!)) out.push({ level: "warning", path: `${p}.image`, msg: `“${s.image}” has no tag, so it means :latest. Pin a version.` });
    for (const port of s.ports ?? []) {
      if (typeof port === "string" && /^\d+:\d+$/.test(port) && +port.split(":")[0] < 60) out.push({ level: "warning", path: `${p}.ports`, msg: `Unquoted "${port}" can be parsed by YAML 1.1 as base-60. Quote port mappings.` });
      if (typeof port === "number") out.push({ level: "info", path: `${p}.ports`, msg: `Port ${port} without a host mapping is published on a random host port.` });
    }
    for (const dep of Array.isArray(s.depends_on) ? s.depends_on : Object.keys(s.depends_on ?? {})) if (!names.includes(dep)) out.push({ level: "error", path: `${p}.depends_on`, msg: `Depends on unknown service “${dep}”.` });
    if (s.restart && !["no", "always", "on-failure", "unless-stopped"].includes(String(s.restart).split(":")[0])) out.push({ level: "error", path: `${p}.restart`, msg: `Invalid restart policy “${s.restart}”.` });
    const env = Array.isArray(s.environment) ? s.environment.map((e: string) => e.split("=")) : Object.entries(s.environment ?? {});
    for (const [k, v] of env) if (SECRET_RE.test(k) && v && !String(v).startsWith("${")) out.push({ level: "warning", path: `${p}.environment.${k}`, msg: "Secret value written in the file. Use an .env file, ${VAR} substitution or secrets:." });
    for (const v of s.volumes ?? []) {
      const src = String(typeof v === "object" ? v.source : v).split(":")[0];
      if (src && !/^[./~$]/.test(src) && !vols.includes(src) && String(v).includes(":")) out.push({ level: "error", path: `${p}.volumes`, msg: `Named volume “${src}” isn't declared under top-level volumes:.` });
    }
    if (s.privileged) out.push({ level: "warning", path: `${p}.privileged`, msg: "privileged: true gives the container full host access." });
    if (s.network_mode === "host") out.push({ level: "info", path: `${p}.network_mode`, msg: "Host networking bypasses port isolation." });
  }
  return out;
}

const K8S_KINDS: Record<string, string> = { Deployment: "apps/v1", StatefulSet: "apps/v1", DaemonSet: "apps/v1", ReplicaSet: "apps/v1", Service: "v1", ConfigMap: "v1", Secret: "v1", Pod: "v1", Namespace: "v1", PersistentVolumeClaim: "v1", ServiceAccount: "v1", Ingress: "networking.k8s.io/v1", NetworkPolicy: "networking.k8s.io/v1", Job: "batch/v1", CronJob: "batch/v1", HorizontalPodAutoscaler: "autoscaling/v2", Role: "rbac.authorization.k8s.io/v1", RoleBinding: "rbac.authorization.k8s.io/v1", ClusterRole: "rbac.authorization.k8s.io/v1", ClusterRoleBinding: "rbac.authorization.k8s.io/v1", PodDisruptionBudget: "policy/v1" };
const DEPRECATED: Record<string, string> = { "extensions/v1beta1": "removed in 1.16/1.22", "apps/v1beta1": "removed in 1.16", "apps/v1beta2": "removed in 1.16", "networking.k8s.io/v1beta1": "removed in 1.22", "batch/v1beta1": "removed in 1.25", "policy/v1beta1": "removed in 1.25", "autoscaling/v2beta2": "removed in 1.26" };

function checkK8s(docs: any[]): Issue[] {
  const out: Issue[] = [];
  const podLabels: { name: string; labels: Record<string, string> }[] = [];
  docs.forEach((d, i) => {
    if (!d) return;
    const p = `doc ${i + 1} (${d.kind ?? "?"}${d.metadata?.name ? ` ${d.metadata.name}` : ""})`;
    if (!d.apiVersion) out.push({ level: "error", path: p, msg: "Missing apiVersion." });
    if (!d.kind) out.push({ level: "error", path: p, msg: "Missing kind." });
    if (!d.metadata?.name && !d.metadata?.generateName) out.push({ level: "error", path: p, msg: "metadata.name is required." });
    if (d.metadata?.name && !/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(d.metadata.name)) out.push({ level: "error", path: p, msg: `Name “${d.metadata.name}” must be lower-case alphanumeric with - or .` });
    if (DEPRECATED[d.apiVersion]) out.push({ level: "error", path: p, msg: `apiVersion ${d.apiVersion} is ${DEPRECATED[d.apiVersion]}.` });
    else if (K8S_KINDS[d.kind] && K8S_KINDS[d.kind] !== d.apiVersion) out.push({ level: "warning", path: p, msg: `${d.kind} normally uses apiVersion ${K8S_KINDS[d.kind]}.` });
    const tpl = d.spec?.template;
    if (tpl) {
      const sel = d.spec?.selector?.matchLabels ?? {};
      const labels = tpl.metadata?.labels ?? {};
      podLabels.push({ name: d.metadata?.name, labels });
      if (!Object.keys(sel).length && d.kind !== "Job" && d.kind !== "CronJob") out.push({ level: "error", path: p, msg: "spec.selector.matchLabels is required." });
      for (const [k, v] of Object.entries(sel)) if (labels[k] !== v) out.push({ level: "error", path: p, msg: `selector ${k}=${v} doesn't match the pod template labels; the Deployment will be rejected.` });
      for (const c of tpl.spec?.containers ?? []) {
        const cp = `${p} › ${c.name}`;
        if (!c.image) out.push({ level: "error", path: cp, msg: "Container has no image." });
        else if (/:latest$/.test(c.image) || !/[:@]/.test(c.image.split("/").pop())) out.push({ level: "warning", path: cp, msg: "Image uses :latest. Pin a tag or digest." });
        if (!c.resources?.requests) out.push({ level: "warning", path: cp, msg: "No resource requests: the scheduler can't place the pod well." });
        if (!c.resources?.limits?.memory) out.push({ level: "info", path: cp, msg: "No memory limit." });
        const mem = c.resources?.limits?.memory ?? c.resources?.requests?.memory;
        if (typeof mem === "string" && /^\d+m$/.test(mem)) out.push({ level: "error", path: cp, msg: `Memory “${mem}” means millibytes. Use Mi or Gi.` });
        if (!c.livenessProbe && !c.readinessProbe) out.push({ level: "info", path: cp, msg: "No liveness/readiness probes." });
        if (c.securityContext?.privileged) out.push({ level: "warning", path: cp, msg: "privileged container." });
        if (!c.securityContext?.runAsNonRoot && !tpl.spec?.securityContext?.runAsNonRoot) out.push({ level: "info", path: cp, msg: "Consider securityContext.runAsNonRoot: true." });
        for (const e of c.env ?? []) if (SECRET_RE.test(e.name) && e.value) out.push({ level: "warning", path: cp, msg: `Env ${e.name} has a plain value. Use valueFrom.secretKeyRef.` });
      }
    }
    if (d.kind === "Secret" && d.data) for (const [k, v] of Object.entries(d.data)) if (!/^[A-Za-z0-9+/]*={0,2}$/.test(String(v))) out.push({ level: "error", path: `${p}.data.${k}`, msg: "Secret data must be Base64 (or use stringData)." });
  });
  docs.filter((d) => d?.kind === "Service").forEach((s) => {
    const sel = s.spec?.selector ?? {};
    if (Object.keys(sel).length && podLabels.length && !podLabels.some((pl) => Object.entries(sel).every(([k, v]) => pl.labels[k] === v))) out.push({ level: "warning", path: `Service ${s.metadata?.name}`, msg: `Selector ${JSON.stringify(sel)} matches no pod template in this file.` });
  });
  return out;
}

function checkGha(d: any): Issue[] {
  const out: Issue[] = [];
  if (!d.on && !d[true as never]) out.push({ level: "error", path: "on", msg: "Missing on: trigger." });
  if (!d.jobs) return [...out, { level: "error", path: "jobs", msg: "Missing jobs:." }];
  const ids = Object.keys(d.jobs);
  if (!d.permissions) out.push({ level: "info", path: "permissions", msg: "Set top-level permissions: (e.g. contents: read) to limit the GITHUB_TOKEN." });
  for (const [id, j] of Object.entries<any>(d.jobs)) {
    const p = `jobs.${id}`;
    if (!/^[A-Za-z_][\w-]*$/.test(id)) out.push({ level: "error", path: p, msg: "Job IDs must start with a letter or _ and contain only alphanumerics, - and _." });
    if (!j["runs-on"] && !j.uses) out.push({ level: "error", path: p, msg: "Job needs runs-on (or uses for a reusable workflow)." });
    for (const n of [j.needs].flat().filter(Boolean)) if (!ids.includes(n)) out.push({ level: "error", path: `${p}.needs`, msg: `Needs unknown job “${n}”.` });
    if (!j.steps && !j.uses) out.push({ level: "error", path: p, msg: "Job has no steps." });
    if (!j["timeout-minutes"]) out.push({ level: "info", path: p, msg: "No timeout-minutes (default is 360)." });
    (j.steps ?? []).forEach((s: any, i: number) => {
      const sp = `${p}.steps[${i}]`;
      if (s.uses && s.run) out.push({ level: "error", path: sp, msg: "A step can't have both uses and run." });
      if (!s.uses && !s.run) out.push({ level: "error", path: sp, msg: "Step needs uses or run." });
      if (s.uses && !s.uses.startsWith("./") && !s.uses.startsWith("docker://") && !/@/.test(s.uses)) out.push({ level: "error", path: sp, msg: `“${s.uses}” has no @version.` });
      if (s.uses && /@(main|master)$/.test(s.uses)) out.push({ level: "warning", path: sp, msg: "Pin actions to a tag or commit SHA, not a branch." });
      if (s.run && /\$\{\{\s*github\.event\.(issue|pull_request|comment|review|head_commit)\.(title|body|head\.ref|message)/.test(s.run)) out.push({ level: "error", path: sp, msg: "Script injection: untrusted event data used directly in run. Pass it through env: instead." });
      for (const [k, v] of Object.entries(s.env ?? {})) if (LIVE_SECRET.test(String(v))) out.push({ level: "error", path: `${sp}.env.${k}`, msg: "Hard-coded credential. Use ${{ secrets.NAME }}." });
    });
  }
  return out;
}

export default function ManifestCheck({ preset }: ToolProps) {
  const kind = (preset?.kind as Kind) ?? "compose";
  const [src, setSrc] = usePref(`manifest:${kind}`, SAMPLES[kind]);
  const [ver, setVer] = useState("1.31");
  const d = useDeferredValue(src);
  const [res, setRes] = useState<{ issues?: Issue[]; error?: string }>({});
  useEffect(() => {
    (async () => {
      try {
        const yaml = await import("js-yaml");
        const docs = yaml.loadAll(d) as any[];
        setRes({ issues: kind === "k8s" ? checkK8s(docs) : kind === "gha" ? checkGha(docs[0] ?? {}) : checkCompose(docs[0] ?? {}) });
      } catch (e) {
        const m = (e as { mark?: { line: number } }).mark;
        setRes({ error: `YAML error${m ? ` on line ${m.line + 1}` : ""}: ${(e as { reason?: string }).reason ?? (e as Error).message}` });
      }
    })();
  }, [d, kind]);
  const n = (l: Issue["level"]) => res.issues?.filter((x) => x.level === l).length ?? 0;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-2">
        {kind === "k8s" && <Select label="Target Kubernetes version" value={ver} onChange={setVer} options={["1.28", "1.29", "1.30", "1.31", "1.32"].map((x) => [x, x] as [string, string])} />}
        <Pane title={kind === "compose" ? "docker-compose.yml" : kind === "k8s" ? "Kubernetes manifests (multi-document OK)" : ".github/workflows/*.yml"} bodyClassName="h-[560px] overflow-auto"><CodeEditor value={src} onChange={setSrc} lang="yaml" minHeight="560px" /></Pane>
      </div>
      <div className="space-y-2">
        {res.error && <Status kind="error">{res.error}</Status>}
        {res.issues && (res.issues.length === 0 ? <Status kind="ok">No problems found.</Status> : <Status kind={n("error") ? "error" : "info"}>{n("error")} errors · {n("warning")} warnings · {n("info")} suggestions</Status>)}
        {res.issues?.map((x, k) => (
          <div key={k} className="rounded-xl border border-border bg-surface p-3 text-[13px] shadow-card">
            <div className="flex items-center gap-2"><span className={clsx("rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase", x.level === "error" ? "bg-bad/15 text-bad" : x.level === "warning" ? "bg-warn/15 text-warn" : "bg-surface-3 text-muted")}>{x.level}</span><code className="font-mono text-[11.5px] text-faint">{x.path}</code></div>
            <p className="mt-1">{x.msg}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
