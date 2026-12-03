"use client";

import { useDeferredValue, useEffect, useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CodeEditor, Pane, Status } from "@/components/ui/kit";
import type { Lang } from "@/components/ui/Editor";

type L = "xml" | "yaml" | "toml" | "csv" | "html" | "css";
interface Issue {
  line: number;
  col?: number;
  msg: string;
  severity: "error" | "warning";
}

const SAMPLES: Record<L, string> = {
  xml: `<?xml version="1.0"?>\n<order id="42">\n  <customer>Ada</customer>\n  <items>\n    <item sku="KB-01" qty="2">\n  </items>\n</order>`,
  yaml: `server:\n  host: 0.0.0.0\n  port: 8080\n\tdebug: true\ndatabase:\n  url: postgres://localhost/app\n  url: postgres://localhost/other\n`,
  toml: `[server]\nhost = "0.0.0.0"\nport = 8080\nport = 9090\n\n[database\nurl = "postgres://localhost/app"\n`,
  csv: `id,name,email\n1,Ada,ada@example.com\n2,Alan\n3,"Grace, Hopper",grace@example.com\n4,"Broken quote,x@y.z\n`,
  html: `<!DOCTYPE html>\n<html>\n<head><title>Demo</title></head>\n<body>\n  <div class="card">\n    <p>Hello <b>world</p></b>\n    <img src="a.png">\n    <a href="#" id="x">one</a><a id="x">two</a>\n  </div>\n</body>\n</html>`,
  css: `.card {\n  display: flexx;\n  colr: red;\n  margin: 10px 20px 30px 40px 50px;\n  border-radius: 8px\n}\n.ok { color: #6d5cff; }\n`,
};
const EDITOR: Record<L, Lang> = { xml: "xml", yaml: "yaml", toml: "text", csv: "text", html: "html", css: "css" };

async function check(lang: L, text: string): Promise<Issue[]> {
  switch (lang) {
    case "xml": {
      const { XMLValidator } = await import("fast-xml-parser");
      const r = XMLValidator.validate(text, { allowBooleanAttributes: true });
      return r === true ? [] : [{ line: r.err.line, col: r.err.col, msg: r.err.msg, severity: "error" }];
    }
    case "yaml": {
      const yaml = await import("js-yaml");
      const issues: Issue[] = [];
      text.split("\n").forEach((l, i) => {
        const tab = l.match(/^\s*\t/);
        if (tab) issues.push({ line: i + 1, col: l.indexOf("\t") + 1, msg: "Tab character used for indentation. YAML only allows spaces.", severity: "error" });
      });
      try {
        yaml.loadAll(text, null, { json: false });
      } catch (e) {
        const m = (e as { mark?: { line: number; column: number }; reason?: string }).mark;
        issues.push({ line: (m?.line ?? 0) + 1, col: (m?.column ?? 0) + 1, msg: (e as { reason?: string }).reason ?? (e as Error).message, severity: "error" });
      }
      return dedupe(issues);
    }
    case "toml": {
      const { parse } = await import("smol-toml");
      try {
        parse(text);
        return [];
      } catch (e) {
        const err = e as { line?: number; column?: number; message: string };
        return [{ line: err.line ?? 1, col: err.column, msg: err.message.split("\n")[0], severity: "error" }];
      }
    }
    case "csv": {
      const Papa = (await import("papaparse")).default;
      const res = Papa.parse<string[]>(text.replace(/\n$/, ""), { skipEmptyLines: false });
      const issues: Issue[] = res.errors.map((e) => ({ line: (e.row ?? 0) + 1, msg: e.message, severity: "error" as const }));
      const width = res.data[0]?.length ?? 0;
      res.data.forEach((row, i) => {
        if (i > 0 && row.length !== width && !(row.length === 1 && row[0] === ""))
          issues.push({ line: i + 1, msg: `Row has ${row.length} column${row.length === 1 ? "" : "s"}; the header has ${width}.`, severity: "error" });
      });
      return issues.sort((a, b) => a.line - b.line);
    }
    case "html": {
      const { HTMLHint } = await import("htmlhint");
      const rules = { "tag-pair": true, "tagname-lowercase": true, "attr-lowercase": true, "attr-value-double-quotes": true, "doctype-first": true, "spec-char-escape": true, "id-unique": true, "src-not-empty": true, "attr-no-duplication": true, "title-require": true, "alt-require": true, "tag-self-close": false, "attr-unsafe-chars": true, "head-script-disabled": false };
      return HTMLHint.verify(text, rules).map((m: { line: number; col: number; message: string; type: string }) => ({ line: m.line, col: m.col, msg: m.message, severity: m.type === "error" ? ("error" as const) : ("warning" as const) }));
    }
    case "css": {
      const { validate } = await import("csstree-validator");
      const res = validate(text, "input.css") as unknown as Record<string, { line?: number; column?: number; message: string }[]> | { line?: number; column?: number; message: string }[];
      const list = Array.isArray(res) ? res : Object.values(res).flat();
      return list.map((e) => ({ line: e.line ?? 1, col: e.column, msg: e.message, severity: "error" as const }));
    }
  }
}

function dedupe(list: Issue[]) {
  const seen = new Set<string>();
  return list.filter((i) => {
    const k = `${i.line}:${i.msg}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export default function SyntaxCheck({ preset }: ToolProps) {
  const lang = (preset?.lang as L) ?? "xml";
  const [text, setText] = usePref(`check:${lang}`, SAMPLES[lang]);
  const deferred = useDeferredValue(text);
  const [issues, setIssues] = useState<Issue[] | null>(null);

  useEffect(() => {
    let c = false;
    if (!deferred.trim()) return setIssues(null);
    check(lang, deferred).then((r) => !c && setIssues(r), (e) => !c && setIssues([{ line: 1, msg: String(e?.message ?? e), severity: "error" }]));
    return () => {
      c = true;
    };
  }, [deferred, lang]);

  const lines = text.split("\n");
  const errors = issues?.filter((i) => i.severity === "error").length ?? 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Pane title={`${lang.toUpperCase()} input`} bodyClassName="h-[520px] overflow-auto">
        <CodeEditor value={text} onChange={setText} lang={EDITOR[lang]} minHeight="520px" />
      </Pane>
      <div>
        {issues && issues.length === 0 && <Status kind="ok">No problems found. This {lang.toUpperCase()} is valid.</Status>}
        {issues && issues.length > 0 && (
          <>
            <Status kind="error">
              {errors} error{errors === 1 ? "" : "s"}
              {issues.length - errors > 0 && `, ${issues.length - errors} warning${issues.length - errors === 1 ? "" : "s"}`}
            </Status>
            <div className="mt-3 space-y-2">
              {issues.map((i, k) => (
                <div key={k} className={clsx("rounded-xl border bg-surface p-3 shadow-card", i.severity === "error" ? "border-bad/30" : "border-warn/40")}>
                  <div className="flex items-baseline gap-2 text-[13px]">
                    <span className={clsx("rounded px-1.5 py-0.5 text-[10.5px] font-semibold uppercase", i.severity === "error" ? "bg-bad/15 text-bad" : "bg-warn/15 text-warn")}>{i.severity}</span>
                    <span className="font-mono text-[12px] text-muted">
                      line {i.line}
                      {i.col ? `, col ${i.col}` : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px]">{i.msg}</p>
                  {lines[i.line - 1] !== undefined && (
                    <pre className="mt-2 overflow-x-auto rounded-md bg-surface-2 px-2.5 py-1.5 font-mono text-[12px]">
                      <span className="mr-3 text-faint select-none">{i.line}</span>
                      {lines[i.line - 1].replace(/\t/g, "→   ")}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
