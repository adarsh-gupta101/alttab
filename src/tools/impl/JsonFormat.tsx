"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { Eraser, FileInput } from "lucide-react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { parseJson, sortKeysDeep } from "@/lib/json";
import { Button, CodeEditor, CopyButton, DownloadButton, Pane, Segmented, Select, Status, Toggle, Toolbar, formatBytes, utf8Bytes } from "@/components/ui/kit";
import { JsonTree } from "@/components/ui/JsonTree";

const SAMPLE = `{"name":"alttab","version":"1.0.0","private":true,"tools":514,"tags":["json","formatter","offline"],"author":{"name":"Ada","email":"ada@example.com"},"features":[{"id":1,"title":"Format","enabled":true},{"id":2,"title":"Validate","enabled":true},{"id":3,"title":"Tree view","enabled":null}]}`;

export default function JsonFormat({ preset }: ToolProps) {
  const initialMode = (preset?.mode as string) ?? "format";
  const [input, setInput] = usePref("input:json-format", SAMPLE);
  const [indent, setIndent] = usePref<string>("json-indent", "2");
  const [sort, setSort] = useState(initialMode === "sort");
  const [mode, setMode] = useState<"format" | "minify">(initialMode === "minify" ? "minify" : "format");
  const [view, setView] = useState<"code" | "tree">("code");
  const deferred = useDeferredValue(input);
  const fileRef = useRef<HTMLInputElement>(null);

  const result = useMemo(() => {
    if (!deferred.trim()) return { out: "", data: undefined as unknown, error: "" };
    try {
      let data = parseJson(deferred);
      if (sort) data = sortKeysDeep(data);
      const space = indent === "tab" ? "\t" : Number(indent);
      const out = mode === "minify" ? JSON.stringify(data) : JSON.stringify(data, null, space);
      return { out, data, error: "" };
    } catch (e) {
      return { out: "", data: undefined, error: (e as Error).message };
    }
  }, [deferred, sort, indent, mode]);

  const inBytes = utf8Bytes(input);
  const outBytes = utf8Bytes(result.out);

  return (
    <div>
      <Toolbar>
        <Segmented value={mode} onChange={setMode} options={[["format", "Beautify"], ["minify", "Minify"]]} />
        {mode === "format" && <Select label="Indent" value={indent} onChange={setIndent} options={[["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tabs"]]} />}
        <Toggle checked={sort} onChange={setSort} label="Sort keys" />
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => setInput(SAMPLE)}>Sample</Button>
          <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}><FileInput className="h-3.5 w-3.5" /> Open file</Button>
          <Button size="sm" variant="ghost" onClick={() => setInput("")}><Eraser className="h-3.5 w-3.5" /> Clear</Button>
          <input ref={fileRef} type="file" accept=".json,application/json,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setInput(await f.text()); e.target.value = ""; }} />
        </div>
      </Toolbar>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Input JSON" actions={<span className="pr-2 text-[11px] text-faint tabular-nums">{formatBytes(inBytes)}</span>} bodyClassName="h-[500px] overflow-auto">
          <CodeEditor value={input} onChange={setInput} lang="json" placeholder="Paste JSON here…" minHeight="500px" />
        </Pane>
        <Pane
          title={<Segmented size="sm" value={view} onChange={setView} options={[["code", "Code"], ["tree", "Tree"]]} />}
          actions={
            <>
              <CopyButton text={result.out} />
              <DownloadButton data={result.out} filename="formatted.json" type="application/json" />
            </>
          }
          bodyClassName="h-[500px] overflow-auto"
        >
          {view === "code" ? <CodeEditor value={result.out} readOnly lang="json" minHeight="500px" /> : result.data !== undefined ? <JsonTree data={result.data} /> : null}
        </Pane>
      </div>
      {result.error ? (
        <Status kind="error">
          <span className="font-semibold">Invalid JSON. </span>
          <span className="whitespace-pre-wrap font-mono text-[12px]">{result.error}</span>
        </Status>
      ) : result.out ? (
        <Status kind="ok">
          Valid JSON · {formatBytes(inBytes)} → {formatBytes(outBytes)}
          {inBytes > 0 && outBytes !== inBytes && <> ({outBytes < inBytes ? "−" : "+"}{Math.abs(Math.round((1 - outBytes / inBytes) * 100))}%)</>}
        </Status>
      ) : null}
    </div>
  );
}
