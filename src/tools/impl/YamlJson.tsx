"use client";

import { useCallback, useState } from "react";
import * as yaml from "js-yaml";
import type { ToolProps } from "..";
import { parseJson } from "@/lib/json";
import { setPref } from "@/lib/storage";
import { Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const YAML_SAMPLE = `# Kubernetes-style config
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  labels: { app: web, tier: frontend }
spec:
  replicas: 3
  template:
    spec:
      containers:
        - name: web
          image: nginx:1.27
          ports:
            - containerPort: 80
          env:
            - name: MODE
              value: production
`;
const JSON_SAMPLE = `{
  "server": { "host": "0.0.0.0", "port": 8080 },
  "database": { "url": "postgres://localhost/app", "pool": 10 },
  "features": ["auth", "billing"],
  "debug": false
}`;

export default function YamlJson({ preset }: ToolProps) {
  const [dir, setDir] = useState((preset?.dir as string) ?? "yaml-json");
  const [indent, setIndent] = useState(2);
  const [sortKeys, setSortKeys] = useState(false);

  const run = useCallback(
    (input: string) => {
      if (dir === "yaml-json") {
        const docs = yaml.loadAll(input);
        const data = docs.length === 1 ? docs[0] : docs;
        return {
          output: JSON.stringify(data, sortKeys ? Object.keys(flattenKeys(data)).sort() : null, indent),
          note: { kind: "ok" as const, text: docs.length > 1 ? `${docs.length} YAML documents converted to a JSON array` : "Valid YAML" },
        };
      }
      const data = parseJson(input);
      return { output: yaml.dump(data, { indent, sortKeys, lineWidth: 120, noRefs: true }), note: { kind: "ok" as const, text: "Converted to YAML" } };
    },
    [dir, indent, sortKeys],
  );

  const isY = dir === "yaml-json";
  return (
    <Transform
      key={dir}
      id={`yaml-json:${dir}`}
      sample={isY ? YAML_SAMPLE : JSON_SAMPLE}
      run={run}
      inputLang={isY ? "yaml" : "json"}
      outputLang={isY ? "json" : "yaml"}
      inputTitle={isY ? "YAML" : "JSON"}
      outputTitle={isY ? "JSON" : "YAML"}
      downloadName={isY ? "data.json" : "data.yaml"}
      accept={isY ? ".yaml,.yml" : ".json"}
      onSwap={(out) => {
        const next = isY ? "json-yaml" : "yaml-json";
        setPref(`input:yaml-json:${next}`, out);
        setDir(next);
      }}
      options={
        <>
          <Select value={dir} onChange={setDir} options={[["yaml-json", "YAML → JSON"], ["json-yaml", "JSON → YAML"]]} />
          <Select label="Indent" value={indent} onChange={setIndent} options={[[2, "2 spaces"], [4, "4 spaces"]]} />
          <Toggle checked={sortKeys} onChange={setSortKeys} label="Sort keys" />
        </>
      }
    />
  );
}

/** Collect every key in a structure so JSON.stringify's replacer array keeps them all (sorted). */
function flattenKeys(v: unknown, acc: Record<string, true> = {}): Record<string, true> {
  if (Array.isArray(v)) v.forEach((x) => flattenKeys(x, acc));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { acc[k] = true; flattenKeys(x, acc); }
  return acc;
}
