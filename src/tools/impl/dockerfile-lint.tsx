"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { CodeEditor, Pane, Status } from "@/components/ui/kit";

const SAMPLE = `FROM node:latest
MAINTAINER ada@example.com
RUN apt-get update
RUN apt-get install -y curl git
ADD . /app
WORKDIR app
RUN npm install
ENV API_KEY=sk_live_123456789
RUN cd /app && npm run build
EXPOSE 3000
USER root
CMD npm start`;

interface Issue { line: number; code: string; level: "error" | "warning" | "info"; msg: string }

function lint(src: string): Issue[] {
  const out: Issue[] = [];
  const lines = src.replace(/\\\r?\n/g, " ").split(/\r?\n/);
  const instr = lines.map((l, i) => ({ i: i + 1, raw: l.trim(), m: l.trim().match(/^(\w+)\s*(.*)$/) })).filter((x) => x.raw && !x.raw.startsWith("#") && x.m);
  let lastUser = "";
  let hasHealth = false;
  let froms = 0;
  let runCount = 0;
  for (const { i, m } of instr) {
    const cmd = m![1].toUpperCase();
    const args = m![2];
    if (m![1] !== cmd) out.push({ line: i, code: "DL-case", level: "info", msg: `Write instructions in upper case (${cmd}).` });
    switch (cmd) {
      case "FROM":
        froms++;
        if (/:latest\b/.test(args) || !/[:@]/.test(args.split(/\s+/)[0]) && !/^scratch$/i.test(args)) out.push({ line: i, code: "DL3007", level: "warning", msg: "Pin the base image to a specific version (not :latest) for reproducible builds." });
        if (/\b(node|python|openjdk|golang|ruby):[\d.]+(?!-(alpine|slim))/.test(args)) out.push({ line: i, code: "size", level: "info", msg: "Consider a -slim or -alpine variant (or distroless) for a smaller, safer image." });
        break;
      case "MAINTAINER": out.push({ line: i, code: "DL4000", level: "error", msg: "MAINTAINER is deprecated. Use LABEL org.opencontainers.image.authors=\"…\"." }); break;
      case "ADD":
        if (!/https?:\/\/|\.tar(\.\w+)?\b|\.tgz\b/.test(args)) out.push({ line: i, code: "DL3020", level: "error", msg: "Use COPY instead of ADD for local files. ADD auto-extracts archives and fetches URLs." });
        break;
      case "WORKDIR": if (!args.startsWith("/") && !args.startsWith("$")) out.push({ line: i, code: "DL3000", level: "error", msg: "Use an absolute WORKDIR path." }); break;
      case "RUN":
        runCount++;
        if (/apt-get update/.test(args) && !/apt-get install/.test(args)) out.push({ line: i, code: "DL3009", level: "warning", msg: "Run apt-get update and install in the same RUN, otherwise the cached update layer gets stale." });
        if (/apt-get install/.test(args) && !/--no-install-recommends/.test(args)) out.push({ line: i, code: "DL3015", level: "info", msg: "Add --no-install-recommends to keep the image small." });
        if (/apt-get install/.test(args) && !/rm -rf \/var\/lib\/apt\/lists/.test(args)) out.push({ line: i, code: "DL3009b", level: "info", msg: "Clean up with && rm -rf /var/lib/apt/lists/* in the same RUN." });
        if (/apt-get install(?!.*=)/.test(args) && /install\s+-y\s+[\w-]+(\s|$)/.test(args)) out.push({ line: i, code: "DL3008", level: "info", msg: "Pin apt package versions (pkg=1.2.3) for reproducible builds." });
        if (/\bapk add\b/.test(args) && !/--no-cache/.test(args)) out.push({ line: i, code: "DL3019", level: "info", msg: "Use apk add --no-cache." });
        if (/\bpip install\b/.test(args) && !/--no-cache-dir/.test(args)) out.push({ line: i, code: "DL3042", level: "info", msg: "Use pip install --no-cache-dir." });
        if (/\bnpm install\b/.test(args)) out.push({ line: i, code: "npm-ci", level: "warning", msg: "Use npm ci (with a lockfile) in images instead of npm install." });
        if (/^\s*cd\s/.test(args) || /&&\s*cd\s/.test(args)) out.push({ line: i, code: "DL3003", level: "warning", msg: "Use WORKDIR instead of cd." });
        if (/\bsudo\b/.test(args)) out.push({ line: i, code: "DL3004", level: "error", msg: "Don't use sudo in RUN; it's unpredictable. Run as root then switch USER." });
        if (/curl[^|]*\|\s*(ba)?sh/.test(args)) out.push({ line: i, code: "DL4006", level: "warning", msg: "Piping curl to a shell: set SHELL [\"/bin/bash\", \"-o\", \"pipefail\", \"-c\"] and verify checksums." });
        if (/chmod\s+777/.test(args)) out.push({ line: i, code: "sec", level: "warning", msg: "chmod 777 gives everyone write access." });
        break;
      case "ENV": case "ARG":
        if (/(PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE_KEY|ACCESS_KEY)\w*\s*[= ]\s*\S+/i.test(args)) out.push({ line: i, code: "secret", level: "error", msg: `Secret in ${cmd}: it's stored in the image layers forever. Use build secrets (RUN --mount=type=secret) or runtime env.` });
        break;
      case "USER": lastUser = args.trim(); break;
      case "HEALTHCHECK": hasHealth = true; break;
      case "CMD": case "ENTRYPOINT":
        if (!args.trim().startsWith("[")) out.push({ line: i, code: "DL3025", level: "warning", msg: `Use the exec (JSON array) form for ${cmd} so signals reach your process: ${cmd} ["npm", "start"].` });
        break;
      case "EXPOSE": if (args.split(/\s+/).some((p) => +p.split("/")[0] > 65535)) out.push({ line: i, code: "DL3011", level: "error", msg: "Invalid port." }); break;
    }
  }
  if (!lastUser || /^(root|0)$/.test(lastUser)) out.push({ line: instr[instr.length - 1]?.i ?? 1, code: "DL3002", level: "warning", msg: "The container runs as root. Add a non-root USER before CMD." });
  if (!hasHealth) out.push({ line: 1, code: "health", level: "info", msg: "No HEALTHCHECK (fine on Kubernetes, which uses probes instead)." });
  if (froms === 1 && /npm run build|go build|mvn|gradle|cargo build/.test(src)) out.push({ line: 1, code: "multistage", level: "info", msg: "Use a multi-stage build so compilers and dev dependencies don't end up in the final image." });
  if (runCount > 5) out.push({ line: 1, code: "layers", level: "info", msg: `${runCount} RUN instructions: combine related commands to reduce layers.` });
  return out.sort((a, b) => a.line - b.line);
}

export default function DockerfileLint() {
  const [src, setSrc] = usePref("dlint:src", SAMPLE);
  const issues = useMemo(() => lint(src), [src]);
  const lines = src.split("\n");
  const n = (l: Issue["level"]) => issues.filter((x) => x.level === l).length;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Pane title="Dockerfile" bodyClassName="h-[560px] overflow-auto"><CodeEditor value={src} onChange={setSrc} minHeight="560px" /></Pane>
      <div className="space-y-2">
        {issues.length === 0 ? <Status kind="ok">No issues found.</Status> : <Status kind={n("error") ? "error" : "info"}>{n("error")} errors · {n("warning")} warnings · {n("info")} suggestions</Status>}
        {issues.map((x, k) => (
          <div key={k} className="rounded-xl border border-border bg-surface p-3 text-[13px] shadow-card">
            <div className="flex items-center gap-2"><span className={clsx("rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase", x.level === "error" ? "bg-bad/15 text-bad" : x.level === "warning" ? "bg-warn/15 text-warn" : "bg-surface-3 text-muted")}>{x.level}</span><span className="font-mono text-[11.5px] text-faint">line {x.line} · {x.code}</span></div>
            <p className="mt-1">{x.msg}</p>
            {lines[x.line - 1] && <pre className="mt-1 overflow-x-auto rounded bg-surface-2 px-2 py-1 font-mono text-[12px]">{lines[x.line - 1]}</pre>}
          </div>
        ))}
        <p className="text-xs text-faint">Rules are based on Hadolint&apos;s DL codes plus common security checks.</p>
      </div>
    </div>
  );
}
