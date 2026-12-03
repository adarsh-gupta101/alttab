"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { NumberInput, Segmented, Select, TextInput, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Op = "case" | "slug" | "dedupe" | "sort" | "replace" | "trim" | "empty" | "number" | "unnumber" | "split" | "join" | "quote" | "extract" | "reverse" | "shuffle" | "eol" | "tabs";
type Case = "camel" | "pascal" | "snake" | "kebab" | "constant" | "title" | "sentence" | "upper" | "lower" | "dot" | "path" | "train" | "alternating" | "inverse";

const SMALL = new Set("a an and as at but by en for if in nor of on or per the to v vs via".split(" "));
const words = (s: string) =>
  s
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

function toCase(line: string, c: Case): string {
  const w = words(line);
  switch (c) {
    case "camel": return w.map((x, i) => (i ? cap(x) : x.toLowerCase())).join("");
    case "pascal": return w.map(cap).join("");
    case "snake": return w.map((x) => x.toLowerCase()).join("_");
    case "kebab": return w.map((x) => x.toLowerCase()).join("-");
    case "constant": return w.map((x) => x.toUpperCase()).join("_");
    case "dot": return w.map((x) => x.toLowerCase()).join(".");
    case "path": return w.map((x) => x.toLowerCase()).join("/");
    case "train": return w.map(cap).join("-");
    case "title": return line.toLowerCase().replace(/[\p{L}\p{N}']+/gu, (m, i: number) => (i > 0 && SMALL.has(m) ? m : cap(m)));
    case "sentence": return line.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toUpperCase());
    case "upper": return line.toUpperCase();
    case "lower": return line.toLowerCase();
    case "alternating": return [...line].map((ch, i) => (i % 2 ? ch.toUpperCase() : ch.toLowerCase())).join("");
    case "inverse": return [...line].map((ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase())).join("");
  }
}

function slugify(s: string, sep: string, lower: boolean, maxLen: number) {
  let out = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/æ/gi, "ae")
    .replace(/ø/gi, "o")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, sep)
    .replace(new RegExp(`\\${sep}+`, "g"), sep)
    .replace(new RegExp(`^\\${sep}|\\${sep}$`, "g"), "");
  if (lower) out = out.toLowerCase();
  if (maxLen > 0 && out.length > maxLen) out = out.slice(0, maxLen).replace(new RegExp(`\\${sep}[^\\${sep}]*$`), "");
  return out;
}

const EXTRACT: Record<string, RegExp> = {
  email: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  url: /\bhttps?:\/\/[^\s<>"'`)\]]+/g,
  ip: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b|\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{1,4}\b|::1\b/gi,
};

const SAMPLES: Record<Op, string> = {
  case: "user account settings\nHTTPRequestHandler\nmax_retry_count\nthe-quick-brown-fox",
  slug: "10 Tips for Writing Clean Code in 2026!\nCafé & Crème Brûlée: A Guide\nWhat's new in v2.0?",
  dedupe: "apple\nbanana\nApple\ncherry\nbanana\n  apple  \ndate",
  sort: "item10\nitem2\nItem1\nbanana\n42\n7\napple",
  replace: "The quick brown fox jumps over the lazy dog.\nThe dog sleeps. The fox runs.",
  trim: "   leading spaces\ntrailing spaces     \n   both   \n\n\n\nmultiple    inner     spaces",
  empty: "line one\n\n\nline two\n   \nline three\n\n",
  number: "const a = 1;\nconst b = 2;\nconsole.log(a + b);",
  unnumber: "1  import React from 'react';\n2  \n3  export default function App() {\n4    return <h1>Hi</h1>;\n5  }",
  split: "apple, banana, cherry, date, elderberry",
  join: "apple\nbanana\ncherry\ndate",
  quote: "1001\n1002\n1003\nO'Brien",
  extract: "Contact ada@example.com or visit https://example.com/docs?x=1.\nServer 10.0.0.12 and 2001:db8::1 are down; ping alan@lab.co.uk.",
  reverse: "Hello, world!\nalttab",
  shuffle: "Ada\nAlan\nGrace\nLinus\nMargaret\nDennis",
  eol: "line one\r\nline two\r\nline three",
  tabs: "function x() {\n\treturn 1;\n\tif (y) {\n\t\tz();\n\t}\n}",
};

export default function TextOp({ preset }: ToolProps) {
  const op = (preset?.op as Op) ?? "case";
  const [to, setTo] = useState<Case>((preset?.to as Case) ?? "camel");
  const [sep, setSep] = useState("-");
  const [lower, setLower] = useState(true);
  const [maxLen, setMaxLen] = useState(0);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [trimLines, setTrimLines] = useState(true);
  const [keep, setKeep] = useState<"first" | "last" | "unique" | "dupes">("first");
  const [count, setCount] = useState(false);
  const [sortMode, setSortMode] = useState<"alpha" | "natural" | "numeric" | "length" | "random">("natural");
  const [desc, setDesc] = useState(false);
  const [find, setFind] = useState("The");
  const [repl, setRepl] = useState("A");
  const [regex, setRegex] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [trimMode, setTrimMode] = useState<"both" | "start" | "end" | "all">("both");
  const [collapse, setCollapse] = useState(true);
  const [dropBlank, setDropBlank] = useState(true);
  const [start, setStart] = useState(1);
  const [fmt, setFmt] = useState("{n}. ");
  const [pad, setPad] = useState(true);
  const [delim, setDelim] = useState(",");
  const [joiner, setJoiner] = useState(", ");
  const [quote, setQuote] = useState("'");
  const [wrapParens, setWrapParens] = useState(true);
  const [what, setWhat] = useState((preset?.what as string) ?? "email");
  const [unique, setUnique] = useState(true);
  const [revMode, setRevMode] = useState<"chars" | "words" | "lines">("chars");
  const [eol, setEol] = useState<"lf" | "crlf" | "cr">("lf");
  const [tabDir, setTabDir] = useState<"spaces" | "tabs">((preset?.dir as "spaces" | "tabs") ?? "spaces");
  const [tabWidth, setTabWidth] = useState(4);
  const [leadingOnly, setLeadingOnly] = useState(true);

  const run = useCallback(
    (input: string) => {
      const lines = input.split(/\r?\n/);
      const note = (t: string) => ({ kind: "info" as const, text: t });
      switch (op) {
        case "case": return { output: lines.map((l) => toCase(l, to)).join("\n") };
        case "slug": return { output: lines.map((l) => slugify(l, sep, lower, maxLen)).join("\n") };
        case "dedupe": {
          const key = (l: string) => (trimLines ? l.trim() : l)[caseSensitive ? "toString" : "toLowerCase"]();
          const counts = new Map<string, number>();
          lines.forEach((l) => counts.set(key(l), (counts.get(key(l)) ?? 0) + 1));
          let out: string[];
          if (keep === "unique") out = lines.filter((l) => counts.get(key(l)) === 1);
          else if (keep === "dupes") out = Array.from(new Set(lines.filter((l) => counts.get(key(l))! > 1).map(key)));
          else {
            const seen = new Set<string>();
            const src = keep === "last" ? [...lines].reverse() : lines;
            out = src.filter((l) => !seen.has(key(l)) && (seen.add(key(l)), true));
            if (keep === "last") out.reverse();
          }
          if (count) out = out.map((l) => `${counts.get(key(l))}\t${l}`);
          return { output: out.join("\n"), note: note(`${lines.length} lines → ${out.length} (${lines.length - out.length} removed)`) };
        }
        case "sort": {
          const coll = new Intl.Collator(undefined, { numeric: sortMode === "natural", sensitivity: caseSensitive ? "case" : "base" });
          const arr = [...lines];
          if (sortMode === "random") {
            for (let i = arr.length - 1; i > 0; i--) {
              const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
              [arr[i], arr[j]] = [arr[j], arr[i]];
            }
          } else arr.sort((a, b) => (sortMode === "numeric" ? (parseFloat(a) || 0) - (parseFloat(b) || 0) : sortMode === "length" ? a.length - b.length || coll.compare(a, b) : coll.compare(a, b)));
          if (desc && sortMode !== "random") arr.reverse();
          return { output: arr.join("\n") };
        }
        case "replace": {
          if (!find) return { output: input };
          let re: RegExp;
          try {
            const src = regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            re = new RegExp(wholeWord ? `\\b${src}\\b` : src, caseSensitive ? "g" : "gi");
          } catch (e) {
            throw new Error("Invalid regex: " + (e as Error).message);
          }
          const n = (input.match(re) ?? []).length;
          return { output: input.replace(re, regex ? repl.replace(/\\n/g, "\n").replace(/\\t/g, "\t") : repl.replace(/\$/g, "$$$$")), note: note(`${n} replacement${n === 1 ? "" : "s"}`) };
        }
        case "trim": {
          let out = lines.map((l) => (trimMode === "start" ? l.trimStart() : trimMode === "end" ? l.trimEnd() : l.trim()));
          if (trimMode === "all") out = out.map((l) => l.replace(/\s+/g, ""));
          if (collapse && trimMode !== "all") out = out.map((l) => l.replace(/[ \t]{2,}/g, " "));
          if (dropBlank) out = out.filter((l, i, a) => l !== "" || (i > 0 && a[i - 1] !== ""));
          return { output: out.join("\n").trim() };
        }
        case "empty": {
          const out = lines.filter((l) => (trimLines ? l.trim() : l) !== "");
          return { output: out.join("\n"), note: note(`${lines.length - out.length} empty lines removed`) };
        }
        case "number": {
          const w = String(start + lines.length - 1).length;
          return { output: lines.map((l, i) => fmt.replace("{n}", pad ? String(start + i).padStart(w, " ") : String(start + i)) + l).join("\n") };
        }
        case "unnumber": return { output: lines.map((l) => l.replace(/^\s*\d+[.:)\]|]?\s?/, "")).join("\n") };
        case "split": {
          const d = delim === "\\n" ? "\n" : delim === "\\t" ? "\t" : delim === "space" ? /\s+/ : delim;
          const parts = input.split(d as string).map((x) => (trimLines ? x.trim() : x)).filter((x) => x !== "");
          return { output: parts.join("\n"), note: note(`${parts.length} items`) };
        }
        case "join": {
          const items = lines.map((l) => (trimLines ? l.trim() : l)).filter((l) => l !== "");
          const j = joiner.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
          return { output: items.join(j), note: note(`${items.length} items`) };
        }
        case "quote": {
          const items = lines.map((l) => l.trim()).filter(Boolean);
          const q = (s: string) => (quote === "'" ? `'${s.replace(/'/g, "''")}'` : quote === '"' ? JSON.stringify(s) : quote === "`" ? `\`${s}\`` : s);
          const body = items.map(q).join(joiner.replace(/\\n/g, "\n"));
          return { output: wrapParens ? `(${body})` : body, note: note(`${items.length} values`) };
        }
        case "extract": {
          let found: string[] = Array.from(input.match(EXTRACT[what]) ?? []);
          found = found.map((x) => x.replace(/[.,;:!?]+$/, ""));
          if (unique) found = Array.from(new Set(found.map((x) => (what === "email" ? x.toLowerCase() : x))));
          return { output: found.join("\n"), note: note(`${found.length} found`) };
        }
        case "reverse": {
          if (revMode === "lines") return { output: [...lines].reverse().join("\n") };
          if (revMode === "words") return { output: lines.map((l) => l.split(/(\s+)/).reverse().join("")).join("\n") };
          const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter() : null;
          return { output: lines.map((l) => (seg ? Array.from(seg.segment(l), (s) => s.segment) : Array.from(l)).reverse().join("")).join("\n") };
        }
        case "shuffle": {
          const arr = [...lines];
          for (let i = arr.length - 1; i > 0; i--) {
            const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
            [arr[i], arr[j]] = [arr[j], arr[i]];
          }
          return { output: arr.join("\n") };
        }
        case "eol": {
          const crlf = (input.match(/\r\n/g) ?? []).length;
          const lf = (input.match(/(?<!\r)\n/g) ?? []).length;
          const cr = (input.match(/\r(?!\n)/g) ?? []).length;
          const norm = input.replace(/\r\n|\r/g, "\n");
          return { output: eol === "crlf" ? norm.replace(/\n/g, "\r\n") : eol === "cr" ? norm.replace(/\n/g, "\r") : norm, note: note(`Input had ${crlf} CRLF, ${lf} LF, ${cr} CR line endings`) };
        }
        case "tabs": {
          const sp = " ".repeat(tabWidth);
          if (tabDir === "spaces") return { output: lines.map((l) => (leadingOnly ? l.replace(/^\t+/, (m) => sp.repeat(m.length)) : l.replace(/\t/g, sp))).join("\n") };
          return { output: lines.map((l) => l.replace(/^ +/, (m) => "\t".repeat(Math.floor(m.length / tabWidth)) + " ".repeat(m.length % tabWidth))).join("\n") };
        }
      }
    },
    [op, to, sep, lower, maxLen, caseSensitive, trimLines, keep, count, sortMode, desc, find, repl, regex, wholeWord, trimMode, collapse, dropBlank, start, fmt, pad, delim, joiner, quote, wrapParens, what, unique, revMode, eol, tabDir, tabWidth, leadingOnly],
  );

  const options = (() => {
    switch (op) {
      case "case":
        return <Select value={to} onChange={setTo} options={[["camel", "camelCase"], ["pascal", "PascalCase"], ["snake", "snake_case"], ["kebab", "kebab-case"], ["constant", "CONSTANT_CASE"], ["title", "Title Case"], ["sentence", "Sentence case"], ["upper", "UPPERCASE"], ["lower", "lowercase"], ["dot", "dot.case"], ["path", "path/case"], ["train", "Train-Case"], ["alternating", "aLtErNaTiNg"], ["inverse", "iNVERSE"]]} />;
      case "slug":
        return (<><Select label="Separator" value={sep} onChange={setSep} options={[["-", "-"], ["_", "_"], [".", "."]]} /><Toggle checked={lower} onChange={setLower} label="Lowercase" /><NumberInput label="Max length (0 = none)" value={maxLen} onChange={setMaxLen} min={0} /></>);
      case "dedupe":
        return (<><Select label="Keep" value={keep} onChange={setKeep} options={[["first", "First occurrence"], ["last", "Last occurrence"], ["unique", "Only lines that appear once"], ["dupes", "Only duplicated lines"]]} /><Toggle checked={caseSensitive} onChange={setCaseSensitive} label="Case-sensitive" /><Toggle checked={trimLines} onChange={setTrimLines} label="Ignore surrounding spaces" /><Toggle checked={count} onChange={setCount} label="Prefix with count" /></>);
      case "sort":
        return (<><Segmented value={sortMode} onChange={setSortMode} options={[["natural", "Natural"], ["alpha", "A→Z"], ["numeric", "Numeric"], ["length", "Length"], ["random", "Random"]]} /><Toggle checked={desc} onChange={setDesc} label="Reverse" /><Toggle checked={caseSensitive} onChange={setCaseSensitive} label="Case-sensitive" /></>);
      case "replace":
        return (<><TextInput value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find" className="w-40 font-mono" /><TextInput value={repl} onChange={(e) => setRepl(e.target.value)} placeholder="Replace with" className="w-40 font-mono" /><Toggle checked={regex} onChange={setRegex} label="Regex ($1 groups)" /><Toggle checked={caseSensitive} onChange={setCaseSensitive} label="Match case" /><Toggle checked={wholeWord} onChange={setWholeWord} label="Whole word" /></>);
      case "trim":
        return (<><Select value={trimMode} onChange={setTrimMode} options={[["both", "Trim both ends"], ["start", "Leading only"], ["end", "Trailing only"], ["all", "Remove all whitespace"]]} /><Toggle checked={collapse} onChange={setCollapse} label="Collapse inner spaces" /><Toggle checked={dropBlank} onChange={setDropBlank} label="Squash blank lines" /></>);
      case "empty":
        return <Toggle checked={trimLines} onChange={setTrimLines} label="Treat whitespace-only lines as empty" />;
      case "number":
        return (<><NumberInput label="Start at" value={start} onChange={setStart} /><Select label="Format" value={fmt} onChange={setFmt} options={[["{n}. ", "1. "], ["{n}: ", "1: "], ["{n}) ", "1) "], ["{n}\t", "1⇥"], ["{n} | ", "1 | "], ["[{n}] ", "[1] "]]} /><Toggle checked={pad} onChange={setPad} label="Align numbers" /></>);
      case "split":
        return (<><Select label="Split on" value={delim} onChange={setDelim} options={[[",", "Comma"], [";", "Semicolon"], ["|", "Pipe"], ["\\t", "Tab"], ["space", "Whitespace"], [" ", "Single space"]]} /><Toggle checked={trimLines} onChange={setTrimLines} label="Trim items" /></>);
      case "join":
        return (<><Select label="Join with" value={joiner} onChange={setJoiner} options={[[", ", "Comma + space"], [",", "Comma"], [";", "Semicolon"], [" | ", "Pipe"], ["\\t", "Tab"], [" ", "Space"], ["", "Nothing"]]} /><Toggle checked={trimLines} onChange={setTrimLines} label="Trim items" /></>);
      case "quote":
        return (<><Select label="Quote" value={quote} onChange={setQuote} options={[["'", "'single' (SQL)"], ['"', '"double" (JSON)'], ["`", "`backtick`"], ["", "None"]]} /><Select label="Separator" value={joiner} onChange={setJoiner} options={[[", ", ", "], [",", ","], [",\\n", ",⏎"]]} /><Toggle checked={wrapParens} onChange={setWrapParens} label="Wrap in ( ) for IN clauses" /></>);
      case "extract":
        return (<><Segmented value={what} onChange={setWhat} options={[["email", "Emails"], ["url", "URLs"], ["ip", "IP addresses"]]} /><Toggle checked={unique} onChange={setUnique} label="Unique only" /></>);
      case "reverse":
        return <Segmented value={revMode} onChange={setRevMode} options={[["chars", "Characters"], ["words", "Words"], ["lines", "Line order"]]} />;
      case "eol":
        return <Segmented value={eol} onChange={setEol} options={[["lf", "LF (Unix, macOS)"], ["crlf", "CRLF (Windows)"], ["cr", "CR (classic Mac)"]]} />;
      case "tabs":
        return (<><Segmented value={tabDir} onChange={setTabDir} options={[["spaces", "Tabs → spaces"], ["tabs", "Spaces → tabs"]]} /><Select label="Tab width" value={tabWidth} onChange={setTabWidth} options={[[2, "2"], [4, "4"], [8, "8"]]} />{tabDir === "spaces" && <Toggle checked={leadingOnly} onChange={setLeadingOnly} label="Leading tabs only" />}</>);
      default:
        return null;
    }
  })();

  return <Transform id={`text:${op}`} sample={SAMPLES[op]} run={run} options={options} wrap={["replace", "slug", "split", "join", "quote"].includes(op)} />;
}
