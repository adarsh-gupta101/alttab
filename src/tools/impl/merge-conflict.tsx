"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { usePref } from "@/lib/storage";
import { Button, CopyButton, Pane, Status, TextArea } from "@/components/ui/kit";

const SAMPLE = `import { api } from "./api";

<<<<<<< HEAD
const TIMEOUT_MS = 5000;
const RETRIES = 3;
=======
const TIMEOUT_MS = 10000;
>>>>>>> feature/slow-networks

export async function load(id: string) {
<<<<<<< HEAD
  return api.get(\`/orders/\${id}\`, { timeout: TIMEOUT_MS, retries: RETRIES });
||||||| merged common ancestors
  return api.get(\`/orders/\${id}\`);
=======
  return api.get(\`/v2/orders/\${id}\`, { timeout: TIMEOUT_MS });
>>>>>>> feature/slow-networks
}
`;

type Seg = { type: "text"; text: string } | { type: "conflict"; ours: string; base?: string; theirs: string; oursLabel: string; theirsLabel: string };
type Choice = "ours" | "theirs" | "both" | "both-rev" | "base" | "custom";

function parse(src: string): Seg[] {
  const lines = src.split("\n");
  const out: Seg[] = [];
  let buf: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith("<<<<<<<")) {
      if (buf.length) out.push({ type: "text", text: buf.join("\n") });
      buf = [];
      const oursLabel = l.slice(7).trim() || "ours";
      const ours: string[] = [];
      const base: string[] = [];
      const theirs: string[] = [];
      let section: "ours" | "base" | "theirs" = "ours";
      let theirsLabel = "theirs";
      for (i++; i < lines.length; i++) {
        const x = lines[i];
        if (x.startsWith("|||||||")) section = "base";
        else if (x.startsWith("=======")) section = "theirs";
        else if (x.startsWith(">>>>>>>")) {
          theirsLabel = x.slice(7).trim() || "theirs";
          break;
        } else (section === "ours" ? ours : section === "base" ? base : theirs).push(x);
      }
      out.push({ type: "conflict", ours: ours.join("\n"), base: base.length ? base.join("\n") : undefined, theirs: theirs.join("\n"), oursLabel, theirsLabel });
    } else buf.push(l);
  }
  if (buf.length) out.push({ type: "text", text: buf.join("\n") });
  return out;
}

export default function MergeConflict() {
  const [src, setSrc] = usePref("merge:src", SAMPLE);
  const segs = useMemo(() => parse(src), [src]);
  const conflicts = segs.filter((s) => s.type === "conflict").length;
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [custom, setCustom] = useState<Record<number, string>>({});

  const resolved = segs
    .map((s, i) => {
      if (s.type === "text") return s.text;
      const c = choices[i];
      if (c === "ours") return s.ours;
      if (c === "theirs") return s.theirs;
      if (c === "both") return [s.ours, s.theirs].filter(Boolean).join("\n");
      if (c === "both-rev") return [s.theirs, s.ours].filter(Boolean).join("\n");
      if (c === "base") return s.base ?? "";
      if (c === "custom") return custom[i] ?? s.ours;
      return `<<<<<<< ${s.oursLabel}\n${s.ours}\n=======\n${s.theirs}\n>>>>>>> ${s.theirsLabel}`;
    })
    .join("\n");
  const left = segs.filter((s, i) => s.type === "conflict" && !choices[i]).length;

  return (
    <div className="space-y-4">
      <Pane title="Paste a file with conflict markers"><TextArea value={src} onChange={(e) => { setSrc(e.target.value); setChoices({}); }} rows={8} className="whitespace-pre" wrap="off" /></Pane>
      {conflicts === 0 ? (
        <Status kind="info">No conflict markers (&lt;&lt;&lt;&lt;&lt;&lt;&lt;) found.</Status>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted">{conflicts} conflict{conflicts > 1 ? "s" : ""} · {left} unresolved</span>
            <Button size="sm" className="ml-auto" onClick={() => setChoices(Object.fromEntries(segs.map((s, i) => [i, "ours"]).filter(([i]) => segs[i as number].type === "conflict")))}>Accept all current</Button>
            <Button size="sm" onClick={() => setChoices(Object.fromEntries(segs.map((s, i) => [i, "theirs"]).filter(([i]) => segs[i as number].type === "conflict")))}>Accept all incoming</Button>
          </div>
          {segs.map((s, i) =>
            s.type === "conflict" ? (
              <div key={i} className={clsx("overflow-hidden rounded-xl border shadow-card", choices[i] ? "border-ok/40" : "border-warn/50")}>
                <div className="grid lg:grid-cols-2">
                  <div className="border-b border-border lg:border-r lg:border-b-0">
                    <div className="bg-[oklch(0.6_0.12_230/0.12)] px-3 py-1.5 text-[12px] font-semibold">Current · {s.oursLabel}</div>
                    <pre className="overflow-x-auto p-3 font-mono text-[12.5px]">{s.ours || <i className="text-faint">(empty)</i>}</pre>
                  </div>
                  <div>
                    <div className="bg-[oklch(0.6_0.16_150/0.12)] px-3 py-1.5 text-[12px] font-semibold">Incoming · {s.theirsLabel}</div>
                    <pre className="overflow-x-auto p-3 font-mono text-[12.5px]">{s.theirs || <i className="text-faint">(empty)</i>}</pre>
                  </div>
                </div>
                {s.base !== undefined && <div className="border-t border-border bg-surface-2 px-3 py-1.5 font-mono text-[12px] text-muted">base: {s.base}</div>}
                <div className="flex flex-wrap gap-1.5 border-t border-border bg-surface-2/60 p-2">
                  {([["ours", "Accept current"], ["theirs", "Accept incoming"], ["both", "Both (current first)"], ["both-rev", "Both (incoming first)"], ...(s.base !== undefined ? [["base", "Use base"]] : []), ["custom", "Edit manually"]] as [Choice, string][]).map(([c, l]) => (
                    <Button key={c} size="sm" variant={choices[i] === c ? "primary" : "secondary"} onClick={() => { setChoices({ ...choices, [i]: c }); if (c === "custom" && custom[i] === undefined) setCustom({ ...custom, [i]: `${s.ours}\n${s.theirs}` }); }}>{l}</Button>
                  ))}
                </div>
                {choices[i] === "custom" && <TextArea value={custom[i] ?? ""} onChange={(e) => setCustom({ ...custom, [i]: e.target.value })} rows={4} className="border-t border-border" />}
              </div>
            ) : null,
          )}
          <Pane title={left ? `Result (${left} conflict${left > 1 ? "s" : ""} still marked)` : "Resolved file"} actions={<CopyButton text={resolved} />}>
            <pre className="max-h-[420px] overflow-auto p-3.5 font-mono text-[12.5px]">{resolved}</pre>
          </Pane>
        </>
      )}
    </div>
  );
}
