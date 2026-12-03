"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, Pane, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */
const BASE = `replicaCount: 1
image:
  repository: ghcr.io/acme/web
  tag: "1.4.2"
  pullPolicy: IfNotPresent
service:
  type: ClusterIP
  port: 80
resources:
  requests: { cpu: 100m, memory: 128Mi }
  limits: { cpu: 500m, memory: 512Mi }
ingress:
  enabled: false
  hosts: [app.example.com]
env:
  LOG_LEVEL: info
  FEATURE_X: "false"
`;
const PROD = `replicaCount: 3
image:
  tag: "1.5.0"
ingress:
  enabled: true
env:
  LOG_LEVEL: warn
resources:
  limits: { memory: 1Gi }
`;

function merge(a: any, b: any, path = "", changes: { path: string; from: unknown; to: unknown }[] = []): any {
  if (b === null) return null;
  if (Array.isArray(b) || typeof b !== "object" || typeof a !== "object" || a === null || Array.isArray(a)) {
    if (JSON.stringify(a) !== JSON.stringify(b)) changes.push({ path: path || "(root)", from: a, to: b });
    return b;
  }
  const out: any = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = merge(a[k], v, path ? `${path}.${k}` : k, changes);
  return out;
}

function setPath(o: any, path: string, value: unknown) {
  const parts = path.split(".");
  let cur = o;
  parts.forEach((p, i) => {
    if (i === parts.length - 1) cur[p] = value;
    else cur = cur[p] = typeof cur[p] === "object" && cur[p] ? cur[p] : {};
  });
}

export default function HelmValues() {
  const [files, setFiles] = usePref("helm:files", JSON.stringify([["values.yaml", BASE], ["values-prod.yaml", PROD]]));
  const list: [string, string][] = (() => { try { return JSON.parse(files); } catch { return [["values.yaml", BASE]]; } })();
  const setList = (l: [string, string][]) => setFiles(JSON.stringify(l));
  const [sets, setSets] = useState("image.tag=1.5.1\nenv.FEATURE_X=true");
  const d = useDeferredValue(files + sets);
  const [res, setRes] = useState<{ yaml?: string; changes?: { path: string; from: unknown; to: unknown; file: string }[]; error?: string }>({});

  useEffect(() => {
    (async () => {
      try {
        const y = await import("js-yaml");
        let acc: any = {};
        const changes: { path: string; from: unknown; to: unknown; file: string }[] = [];
        list.forEach(([name, text], i) => {
          const c: { path: string; from: unknown; to: unknown }[] = [];
          acc = merge(acc, (y.load(text) as any) ?? {}, "", c);
          if (i > 0) changes.push(...c.map((x) => ({ ...x, file: name })));
        });
        for (const line of sets.split("\n").map((l) => l.trim()).filter(Boolean)) {
          const [k, ...v] = line.split("=");
          const raw = v.join("=");
          const val = /^(true|false)$/.test(raw) ? raw === "true" : /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
          const before = k.split(".").reduce((o: any, p) => o?.[p], acc);
          setPath(acc, k.trim(), val);
          changes.push({ path: k.trim(), from: before, to: val, file: "--set" });
        }
        setRes({ yaml: y.dump(acc, { lineWidth: 200 }), changes });
      } catch (e) {
        setRes({ error: (e as Error).message });
      }
    })();
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps

  const helmCmd = `helm upgrade --install my-release ./chart ${list.map(([n]) => `-f ${n}`).join(" ")} ${sets.split("\n").filter(Boolean).map((s) => `--set ${s}`).join(" ")}`;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Values files merge left to right like Helm does: later files override earlier ones, maps merge deeply, lists are replaced, and <code className="font-mono">--set</code> wins last.</p>
      <div className="grid gap-3 lg:grid-cols-3">
        {list.map(([name, text], i) => (
          <Pane key={i} title={<input value={name} onChange={(e) => setList(list.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} className="bg-transparent font-mono outline-none" />} actions={list.length > 1 && <Button size="sm" variant="ghost" onClick={() => setList(list.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>} bodyClassName="h-[300px] overflow-auto">
            <CodeEditor value={text} onChange={(v) => setList(list.map((x, j) => (j === i ? [x[0], v] : x)))} lang="yaml" minHeight="300px" />
          </Pane>
        ))}
        <div className="space-y-3">
          {list.length < 4 && <Button onClick={() => setList([...list, [`values-${list.length}.yaml`, ""]])}><Plus className="h-4 w-4" /> Add values file</Button>}
          <Pane title="--set overrides (one per line)"><textarea value={sets} onChange={(e) => setSets(e.target.value)} rows={5} className="w-full bg-transparent p-3 font-mono text-[12.5px] outline-none" /></Pane>
          <Pane title="Command" actions={<CopyButton text={helmCmd} />}><p className="p-3 font-mono text-[11.5px] break-all">{helmCmd}</p></Pane>
        </div>
      </div>
      {res.error && <Status kind="error">{res.error}</Status>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Effective values" actions={res.yaml && <CopyButton text={res.yaml} />} bodyClassName="max-h-[480px] overflow-auto"><CodeEditor value={res.yaml ?? ""} readOnly lang="yaml" minHeight="0" /></Pane>
        <Pane title={`Overrides (${res.changes?.length ?? 0})`} bodyClassName="max-h-[480px] overflow-auto">
          <table className="w-full text-[12.5px]"><tbody>{res.changes?.map((c, i) => <tr key={i} className="border-b border-border"><td className="px-3 py-1.5 font-mono text-accent">{c.path}</td><td className="px-3 py-1.5 font-mono text-bad line-through">{c.from === undefined ? "" : JSON.stringify(c.from)}</td><td className="px-3 py-1.5 font-mono text-ok">{JSON.stringify(c.to)}</td><td className="px-3 py-1.5 text-[11px] text-faint">{c.file}</td></tr>)}</tbody></table>
        </Pane>
      </div>
    </div>
  );
}
