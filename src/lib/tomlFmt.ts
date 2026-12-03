/**
 * Small, comment-preserving TOML formatter (replaces @taplo/lib, whose 35 MB bundle exceeds Cloudflare's file limit).
 * Validates with smol-toml first, then reprints:
 *  - `key = value` spacing, dotted keys and table headers without stray spaces
 *  - single-line arrays as `[a, b]`, multi-line arrays indented one item per line with trailing commas
 *  - inline tables as `{ a = 1, b = 2 }`
 *  - one blank line before each table header (comments directly above a header stay attached)
 *  - trailing whitespace removed, runs of blank lines collapsed
 * Strings (including multi-line ones) are copied verbatim.
 */
import { parse } from "smol-toml";

type Tok = { t: "nl" | "comment" | "str" | "bare" | "p"; v: string };

function closeMulti(s: string, i: number, q: string): number {
  const end = s.indexOf(q, i + 3);
  if (end < 0) throw new Error("Unterminated multi-line string");
  let j = end + 3;
  // up to two extra quote characters may belong to the content (e.g. """a"""" )
  while (j < s.length && s[j] === q[0] && j - end < 5) j++;
  return j;
}

function tokenize(s: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === " " || c === "\t" || c === "\r") { i++; continue; }
    if (c === "\n") { toks.push({ t: "nl", v: "\n" }); i++; continue; }
    if (c === "#") { const e = s.indexOf("\n", i); const end = e < 0 ? s.length : e; toks.push({ t: "comment", v: s.slice(i, end).trimEnd() }); i = end; continue; }
    if (s.startsWith('"""', i)) { const j = closeMulti(s, i, '"""'); toks.push({ t: "str", v: s.slice(i, j) }); i = j; continue; }
    if (s.startsWith("'''", i)) { const j = closeMulti(s, i, "'''"); toks.push({ t: "str", v: s.slice(i, j) }); i = j; continue; }
    if (c === '"') { const m = /^"(?:[^"\\\n]|\\.)*"/.exec(s.slice(i)); if (!m) throw new Error("Unterminated string"); toks.push({ t: "str", v: m[0] }); i += m[0].length; continue; }
    if (c === "'") { const m = /^'[^'\n]*'/.exec(s.slice(i)); if (!m) throw new Error("Unterminated string"); toks.push({ t: "str", v: m[0] }); i += m[0].length; continue; }
    if ("[]{},=.".includes(c)) {
      // a '.' that starts or continues a number/key is part of a bare token, handled below
      if (c !== "." || !/[\w-]/.test(s[i + 1] ?? "") || toks.at(-1)?.t === "bare" || toks.at(-1)?.t === "str") { toks.push({ t: "p", v: c }); i++; continue; }
    }
    const m = /^[A-Za-z0-9_\-+:.]+/.exec(s.slice(i));
    if (!m) throw new Error(`Unexpected character '${c}'`);
    let v = m[0];
    i += v.length;
    // local date followed by a space-separated time: 1979-05-27 07:32:00Z
    const time = /^ (\d{2}:\d{2}[\w:.+-]*)/.exec(s.slice(i));
    if (/^\d{4}-\d{2}-\d{2}$/.test(v) && time) { v += " " + time[1]; i += time[0].length; }
    // split dotted bare keys/headers into segments so spacing can be normalised; keep numbers/dates whole
    if (v.includes(".") && !/^[+-]?(\d|inf|nan)/.test(v)) {
      v.split(".").forEach((part, k) => { if (k) toks.push({ t: "p", v: "." }); if (part) toks.push({ t: "bare", v: part }); });
    } else toks.push({ t: "bare", v });
  }
  return toks;
}

export function formatToml(src: string, indent = "  "): string {
  parse(src); // throws a descriptive error with line/column on invalid TOML
  const toks = tokenize(src.replace(/^﻿/, ""));
  let i = 0;
  const at = (o = 0) => toks[i + o];
  const isP = (v: string, o = 0) => at(o)?.t === "p" && at(o).v === v;

  const readKey = (stop: string) => {
    let k = "";
    while (i < toks.length && !isP(stop)) {
      const tk = toks[i++];
      if (tk.t === "nl" || tk.t === "comment") continue;
      k += tk.v;
    }
    i++; // consume stop
    return k;
  };

  const value = (depth: number): string => {
    const tk = at();
    if (!tk) throw new Error("Expected a value");
    if (isP("[")) {
      i++;
      const items: { v?: string; c?: string }[] = [];
      let multi = false;
      while (i < toks.length && !isP("]")) {
        const x = at();
        if (x.t === "nl") { multi = true; i++; continue; }
        if (x.t === "comment") {
          multi = true;
          i++;
          // a comment on the same line as the previous item stays attached to it
          const prev = items.at(-1);
          if (prev?.v !== undefined && !prev.c && toks[i - 2]?.t !== "nl") prev.c = x.v;
          else items.push({ c: x.v });
          continue;
        }
        if (isP(",")) { i++; continue; }
        items.push({ v: value(depth + 1) });
      }
      i++; // ]
      const vals = items.filter((x) => x.v !== undefined);
      if (!vals.length && !items.length) return "[]";
      if (!multi) return `[${vals.map((x) => x.v).join(", ")}]`;
      const pad = indent.repeat(depth + 1);
      const body = items.map((x) => (x.v === undefined ? pad + x.c : `${pad}${x.v},${x.c ? " " + x.c : ""}`));
      return `[\n${body.join("\n")}\n${indent.repeat(depth)}]`;
    }
    if (isP("{")) {
      i++;
      const pairs: string[] = [];
      while (i < toks.length && !isP("}")) {
        if (at().t === "nl" || at().t === "comment" || isP(",")) { i++; continue; }
        const k = readKey("=");
        pairs.push(`${k} = ${value(depth)}`);
      }
      i++; // }
      return pairs.length ? `{ ${pairs.join(", ")} }` : "{}";
    }
    i++;
    return tk.v;
  };

  const lines: string[] = [];
  let commentStart: number | null = null; // index where the current run of comment lines began
  let blank = false;
  const push = (line: string, isComment = false) => {
    if (blank && lines.length) { lines.push(""); commentStart = null; }
    blank = false;
    if (isComment) commentStart ??= lines.length;
    else commentStart = null;
    lines.push(line);
  };

  while (i < toks.length) {
    const tk = at();
    if (tk.t === "nl") {
      let n = 0;
      while (at()?.t === "nl") { n++; i++; }
      if (n >= 2) { blank = true; commentStart = null; }
      continue;
    }
    if (tk.t === "comment") { push(tk.v, true); i++; continue; }
    let line: string;
    let header = false;
    if (isP("[")) {
      header = true;
      const double = isP("[", 1);
      i += double ? 2 : 1;
      const k = readKey("]");
      if (double) i++; // second ]
      line = double ? `[[${k}]]` : `[${k}]`;
    } else {
      const k = readKey("=");
      line = `${k} = ${value(0)}`;
    }
    if (at()?.t === "comment") line += " " + toks[i++].v;
    if (header && lines.length) {
      const insertAt = blank ? lines.length : commentStart ?? lines.length;
      if (!blank && lines[insertAt - 1] !== "") { lines.splice(insertAt, 0, ""); }
    }
    push(line);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
