"use client";

import { useCallback, useState } from "react";
import { Segmented, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const SAMPLE = `export async function loadUser(id) {
  console.log("loading user", id);
  debugger;
  const res = await fetch(\`/api/users/\${id}\`);
  console.debug({ status: res.status, headers: Object.fromEntries(res.headers) });
  if (!res.ok) {
    console.error("failed to load", id, res.status); // keep errors?
    throw new Error("HTTP " + res.status);
  }
  const user = await res.json();
  console.table(user.roles);
  return user; // console.log in a comment stays
}
`;

type Lang = "js" | "py" | "java" | "go" | "php";
const METHODS = ["log", "debug", "info", "warn", "error", "trace", "table", "dir", "time", "timeEnd", "group", "groupEnd", "count", "assert"];

/** Finds the end of a call starting at `open` (index of "(") honoring strings, template literals and nesting. */
function callEnd(src: string, open: number) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === "\\") i++;
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i;
  }
  return -1;
}

/** Removes statements like `prefix(...)` with an optional trailing semicolon, and whole lines if they become empty. */
function strip(src: string, re: RegExp, keepComments: boolean) {
  let out = "";
  let i = 0;
  let removed = 0;
  // skip occurrences that are inside comments or strings
  const inCommentOrString = (idx: number) => {
    const lineStart = src.lastIndexOf("\n", idx - 1) + 1;
    const before = src.slice(lineStart, idx);
    if (/\/\/|#(?!\[)/.test(before.replace(/(["'`])(?:(?!\1).)*\1/g, ""))) return true;
    const q = (before.match(/(?<!\\)["'`]/g) ?? []).length;
    return q % 2 === 1;
  };
  re.lastIndex = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (keepComments && inCommentOrString(m.index)) continue;
    const open = m.index + m[0].length - 1;
    const end = callEnd(src, open);
    if (end < 0) continue;
    let stop = end + 1;
    while (src[stop] === " " || src[stop] === "\t") stop++;
    if (src[stop] === ";") stop++;
    const lineStart = src.lastIndexOf("\n", m.index - 1) + 1;
    const lineEnd = src.indexOf("\n", stop);
    const prefix = src.slice(lineStart, m.index);
    const suffix = src.slice(stop, lineEnd < 0 ? src.length : lineEnd);
    if (!prefix.trim() && (!suffix.trim() || /^\s*\/\//.test(suffix))) {
      out += src.slice(i, lineStart);
      i = lineEnd < 0 ? src.length : lineEnd + 1;
    } else {
      out += src.slice(i, m.index);
      i = stop;
    }
    removed++;
    re.lastIndex = i;
  }
  return { code: out + src.slice(i), removed };
}

export default function ConsoleClean() {
  const [lang, setLang] = useState<Lang>("js");
  const [keepErrors, setKeepErrors] = useState(true);
  const [debuggerToo, setDebuggerToo] = useState(true);
  const run = useCallback((input: string) => {
    let methods = METHODS;
    if (keepErrors) methods = methods.filter((m) => m !== "error" && m !== "warn");
    const pattern = {
      js: `\\bconsole\\s*\\.\\s*(?:${methods.join("|")})\\s*\\(`,
      py: `(?<![\\w.])(?:print|pprint|breakpoint|ic)\\s*\\(${keepErrors ? "" : "|\\blogging\\.(?:debug|info)\\s*\\("}`,
      java: `\\bSystem\\s*\\.\\s*(?:out${keepErrors ? "" : "|err"})\\s*\\.\\s*print(?:ln|f)?\\s*\\(|\\b\\w+\\.printStackTrace\\s*\\(`,
      go: `\\b(?:fmt\\.Print(?:ln|f)?|log\\.Print(?:ln|f)?|println|print)\\s*\\(`,
      php: `\\b(?:var_dump|print_r|var_export|dd|dump|error_log)\\s*\\(`,
    }[lang];
    let { code, removed } = strip(input, new RegExp(pattern, "g"), true);
    if (debuggerToo && lang === "js") {
      const before = code;
      code = code.replace(/^[ \t]*debugger;?[ \t]*\r?\n/gm, "").replace(/\bdebugger;?/g, "");
      removed += (before.match(/\bdebugger\b/g) ?? []).length;
    }
    return { output: code, note: { kind: removed ? "ok" : "info", text: removed ? `Removed ${removed} statement${removed > 1 ? "s" : ""}.` : "Nothing to remove." } } as const;
  }, [lang, keepErrors, debuggerToo]);
  return (
    <Transform
      id="console-clean"
      sample={SAMPLE}
      run={run}
      inputLang={lang === "py" ? "python" : lang === "java" ? "java" : lang === "go" ? "go" : "javascript"}
      outputLang={lang === "py" ? "python" : lang === "java" ? "java" : lang === "go" ? "go" : "javascript"}
      options={
        <>
          <Segmented value={lang} onChange={setLang} size="sm" options={[["js", "JS/TS"], ["py", "Python"], ["java", "Java"], ["go", "Go"], ["php", "PHP"]]} />
          <Toggle checked={keepErrors} onChange={setKeepErrors} label="Keep error/warn" />
          {lang === "js" && <Toggle checked={debuggerToo} onChange={setDebuggerToo} label="Remove debugger" />}
        </>
      }
    />
  );
}
