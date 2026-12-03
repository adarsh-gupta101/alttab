"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { generate, parseCurl, type Target } from "@/lib/curl";
import { Select } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import { langFor } from "@/components/ui/Editor";

const SAMPLE = `curl -X POST 'https://api.example.com/v1/orders?expand=items' \\
  -H 'Authorization: Bearer sk_test_123' \\
  -H 'Content-Type: application/json' \\
  -d '{"customer":"cus_42","items":[{"sku":"KB-01","qty":2}],"notify":true}'`;

const TARGETS: [Target, string, string][] = [
  ["fetch", "JavaScript fetch", "js"], ["axios", "Axios", "js"], ["node", "Node.js https", "mjs"], ["python", "Python requests", "py"],
  ["java", "Java HttpClient", "java"], ["go", "Go net/http", "go"], ["php", "PHP cURL", "php"], ["csharp", "C# HttpClient", "cs"],
  ["rust", "Rust reqwest", "rs"], ["ruby", "Ruby Net::HTTP", "rb"], ["powershell", "PowerShell", "ps1"], ["http", "Raw HTTP", "http"],
];

const LANG_OF: Record<Target, string> = { fetch: "javascript", axios: "javascript", node: "javascript", python: "python", java: "java", go: "go", php: "php", csharp: "csharp", rust: "rust", ruby: "ruby", powershell: "powershell", http: "http" };

export default function Curl({ preset }: ToolProps) {
  const [target, setTarget] = useState<Target>((preset?.target as Target) ?? "fetch");
  const run = useCallback(
    (input: string) => {
      const req = parseCurl(input);
      return {
        output: generate(req, target),
        note: { kind: "info" as const, text: `${req.method} ${req.url}${req.headers.length ? ` · ${req.headers.length} header${req.headers.length > 1 ? "s" : ""}` : ""}${req.body ? ` · ${req.bodyKind} body` : ""}${req.multipart ? ` · multipart (${req.multipart.length} parts)` : ""}${req.auth ? " · basic auth" : ""}` },
      };
    },
    [target],
  );
  const t = TARGETS.find((x) => x[0] === target)!;
  return (
    <Transform
      id="curl"
      sample={SAMPLE}
      run={run}
      inputTitle="cURL command"
      outputTitle={t[1]}
      outputLang={langFor(LANG_OF[target])}
      downloadName={`request.${t[2]}`}
      wrap
      options={<Select label="Language" value={target} onChange={setTarget} options={TARGETS.map(([v, l]) => [v, l] as [Target, string])} />}
    />
  );
}
