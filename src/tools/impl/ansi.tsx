"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { usePref } from "@/lib/storage";
import { CopyButton, DownloadButton, Pane, Segmented, TextArea, Toggle } from "@/components/ui/kit";

const E = "\u001b[";
const SAMPLE = [
  `${E}1;32m✓${E}0m build ${E}2m(4.21s)${E}0m`,
  `${E}33mwarn${E}0m  ${E}36msrc/app.tsx${E}0m:${E}33m14${E}0m:${E}33m7${E}0m  'unused' is defined but never used`,
  `${E}31;1merror${E}0m ${E}4mTS2322${E}0m: Type ${E}35m'string'${E}0m is not assignable to type ${E}35m'number'${E}0m`,
  `${E}38;5;208m256-colour orange${E}0m · ${E}38;2;99;102;241mtruecolour indigo${E}0m · ${E}7m inverse ${E}0m`,
  `${E}42;30m PASS ${E}0m tests/api.test.ts  ${E}41;37m FAIL ${E}0m tests/db.test.ts`,
].join("\n");

/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Ansi() {
  const [text, setText] = usePref("ansi:text", SAMPLE.replace(/\u001b/g, "\\e"));
  const [Up, setUp] = useState<any>(null);
  const [mode, setMode] = useState<"inline" | "classes">("inline");
  const [dark, setDark] = useState(true);
  const [links, setLinks] = useState(true);
  useEffect(() => { import("ansi_up").then((m: any) => setUp(() => m.AnsiUp ?? m.default)); }, []);
  const d = useDeferredValue(text);
  const html = useMemo(() => {
    if (!Up) return "";
    const a = new Up();
    a.use_classes = mode === "classes";
    a.url_allowlist = links ? { http: 1, https: 1 } : {};
    // accept literal escapes people paste from code/logs: \e, \x1b, \033, \u001b, ^[
    const src = d.replace(/\\(?:e|x1b|033|u001b)|\^\[/gi, "\u001b");
    return a.ansi_to_html(src);
  }, [Up, d, mode, links]);
  const page = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:${dark ? "#0b0d12" : "#fff"};color:${dark ? "#e5e7eb" : "#111"}}pre{font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;padding:16px;white-space:pre-wrap}</style><pre>${html}</pre>`;
  const plain = d.replace(/\\(?:e|x1b|033|u001b)|\^\[/gi, "\u001b").replace(/\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007]*\u0007/g, "");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={mode} onChange={setMode} size="sm" options={[["inline", "Inline styles"], ["classes", "CSS classes"]]} />
        <Toggle checked={dark} onChange={setDark} label="Dark background" />
        <Toggle checked={links} onChange={setLinks} label="Linkify URLs" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Terminal output with ANSI codes (raw ESC, \e, \x1b, \033 all work)"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={14} /></Pane>
        <Pane title="Preview">
          <pre className="min-h-[300px] overflow-auto p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap" style={{ background: dark ? "#0b0d12" : "#fff", color: dark ? "#e5e7eb" : "#111" }} dangerouslySetInnerHTML={{ __html: html }} />
        </Pane>
      </div>
      <Pane title="HTML" actions={<div className="flex gap-2"><CopyButton text={html} /><DownloadButton data={page} filename="terminal.html" type="text/html" label="Page" /></div>}><pre className="max-h-56 overflow-auto p-3 font-mono text-[11.5px] break-all whitespace-pre-wrap">{html}</pre></Pane>
      <Pane title="Plain text (codes stripped)" actions={<CopyButton text={plain} />}><pre className="max-h-40 overflow-auto p-3 font-mono text-[12px]">{plain}</pre></Pane>
    </div>
  );
}
