"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { ArrowLeftRight, Eraser, FileInput } from "lucide-react";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, DownloadButton, Pane, Status, Toolbar, utf8Bytes, formatBytes } from "./kit";
import type { Lang } from "./Editor";
import { useRef } from "react";

export interface TransformResult {
  output: string;
  /** Optional status message under the panes */
  note?: { kind: "ok" | "error" | "info"; text: React.ReactNode };
}

/**
 * The shared "input → output" workspace used by most text tools.
 * Input is persisted per tool so a refresh doesn't lose work.
 */
export function Transform({
  id,
  sample,
  run,
  inputLang = "text",
  outputLang = "text",
  inputTitle = "Input",
  outputTitle = "Output",
  options,
  onSwap,
  downloadName = "output.txt",
  wrap,
  accept,
  showSize = true,
}: {
  id: string;
  sample: string;
  run: (input: string) => TransformResult | Promise<TransformResult>;
  inputLang?: Lang;
  outputLang?: Lang;
  inputTitle?: string;
  outputTitle?: string;
  options?: React.ReactNode;
  onSwap?: (output: string) => void;
  downloadName?: string;
  wrap?: boolean;
  accept?: string;
  showSize?: boolean;
}) {
  const [input, setInput] = usePref<string>(`input:${id}`, sample);
  const deferred = useDeferredValue(input);
  const fileRef = useRef<HTMLInputElement>(null);

  const [result, setResult] = useState<TransformResult>({ output: "" });
  useEffect(() => {
    let cancelled = false;
    const fail = (e: unknown) => !cancelled && setResult({ output: "", note: { kind: "error", text: (e as Error)?.message ?? String(e) } });
    if (!deferred.trim()) {
      setResult({ output: "" });
      return;
    }
    try {
      const r = run(deferred);
      if (r instanceof Promise) r.then((v) => !cancelled && setResult(v), fail);
      else setResult(r);
    } catch (e) {
      fail(e);
    }
    return () => {
      cancelled = true;
    };
  }, [deferred, run]);

  return (
    <div>
      <Toolbar>
        {options}
        <div className="ml-auto flex items-center gap-1">
          {onSwap && (
            <Button size="sm" variant="ghost" onClick={() => onSwap(result.output)} disabled={!result.output}>
              <ArrowLeftRight className="h-3.5 w-3.5" /> Swap
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setInput(sample)}>
            Sample
          </Button>
          <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
            <FileInput className="h-3.5 w-3.5" /> Open file
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setInput("")}>
            <Eraser className="h-3.5 w-3.5" /> Clear
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setInput(await f.text());
              e.target.value = "";
            }}
          />
        </div>
      </Toolbar>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane
          title={inputTitle}
          actions={showSize && <span className="pr-2 text-[11px] text-faint tabular-nums">{formatBytes(utf8Bytes(input))}</span>}
          bodyClassName="h-[460px] overflow-auto"
        >
          <CodeEditor value={input} onChange={setInput} lang={inputLang} placeholder="Paste or type here…" minHeight="460px" wrap={wrap} />
        </Pane>
        <Pane
          title={outputTitle}
          actions={
            <>
              {showSize && result.output && <span className="pr-1 text-[11px] text-faint tabular-nums">{formatBytes(utf8Bytes(result.output))}</span>}
              <CopyButton text={result.output} />
              <DownloadButton data={result.output} filename={downloadName} />
            </>
          }
          bodyClassName="h-[460px] overflow-auto"
        >
          <CodeEditor value={result.output} readOnly lang={outputLang} minHeight="460px" wrap={wrap} />
        </Pane>
      </div>
      {result.note && <Status kind={result.note.kind}>{result.note.text}</Status>}
    </div>
  );
}
