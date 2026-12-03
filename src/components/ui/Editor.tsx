"use client";

import CodeMirror, { EditorView, type Extension } from "@uiw/react-codemirror";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { json } from "@codemirror/lang-json";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { javascript } from "@codemirror/lang-javascript";
import { markdown } from "@codemirror/lang-markdown";
import { xml } from "@codemirror/lang-xml";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { java } from "@codemirror/lang-java";
import { python } from "@codemirror/lang-python";
import { go } from "@codemirror/lang-go";
import { useMemo } from "react";

export type Lang =
  | "json" | "sql" | "yaml" | "javascript" | "typescript" | "jsx" | "markdown" | "xml" | "html" | "css"
  | "java" | "python" | "go" | "text";

function langExt(lang: Lang): Extension[] {
  switch (lang) {
    case "json": return [json()];
    case "sql": return [sql()];
    case "yaml": return [yaml()];
    case "javascript": return [javascript()];
    case "typescript": return [javascript({ typescript: true })];
    case "jsx": return [javascript({ jsx: true, typescript: true })];
    case "markdown": return [markdown()];
    case "xml": return [xml()];
    case "html": return [html()];
    case "css": return [css()];
    case "java": return [java()];
    case "python": return [python()];
    case "go": return [go()];
    default: return [];
  }
}

/** Maps output languages that lack a CM package onto a close relative. */
export function langFor(name: string): Lang {
  const m: Record<string, Lang> = {
    typescript: "typescript", zod: "typescript", javascript: "javascript", fetch: "javascript", axios: "javascript", node: "javascript",
    java: "java", kotlin: "java", csharp: "java", swift: "java", dart: "java", rust: "java", php: "java",
    python: "python", pydantic: "python", go: "go", json: "json", yaml: "yaml", sql: "sql", xml: "xml", html: "html", css: "css",
    markdown: "markdown", ruby: "python", powershell: "text", http: "text",
  };
  return m[name] ?? "text";
}

const theme = EditorView.theme({
  "&": { backgroundColor: "transparent", color: "var(--fg)", fontSize: "13px", height: "100%" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.6" },
  ".cm-content": { caretColor: "var(--accent)", padding: "10px 0" },
  ".cm-gutters": { backgroundColor: "transparent", color: "var(--faint)", border: "none", paddingLeft: "4px" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--muted)" },
  ".cm-activeLine": { backgroundColor: "color-mix(in oklch, var(--accent) 5%, transparent)" },
  "&.cm-focused": { outline: "none" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "color-mix(in oklch, var(--accent) 22%, transparent) !important" },
  ".cm-cursor": { borderLeftColor: "var(--accent)", borderLeftWidth: "2px" },
  ".cm-placeholder": { color: "var(--faint)" },
  ".cm-foldPlaceholder": { backgroundColor: "var(--surface-3)", border: "none", color: "var(--muted)" },
  ".cm-matchingBracket": { backgroundColor: "color-mix(in oklch, var(--accent) 18%, transparent)", outline: "none" },
  ".cm-tooltip": { backgroundColor: "var(--surface)", border: "1px solid var(--border)" },
  ".cm-searchMatch": { backgroundColor: "color-mix(in oklch, var(--warn) 35%, transparent)" },
  ".cm-panels": { backgroundColor: "var(--surface-2)", color: "var(--fg)" },
});

const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: "oklch(0.6 0.2 320)" },
  { tag: [t.string, t.special(t.string)], color: "oklch(0.6 0.14 150)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "oklch(0.65 0.16 50)" },
  { tag: [t.propertyName, t.attributeName], color: "oklch(0.58 0.17 260)" },
  { tag: [t.typeName, t.className, t.tagName], color: "oklch(0.62 0.15 200)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "oklch(0.6 0.16 290)" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--faint)", fontStyle: "italic" },
  { tag: [t.heading], color: "var(--accent)", fontWeight: "700" },
  { tag: [t.emphasis], fontStyle: "italic" },
  { tag: [t.strong], fontWeight: "700" },
  { tag: [t.link, t.url], color: "var(--accent)", textDecoration: "underline" },
  { tag: [t.meta, t.processingInstruction], color: "var(--muted)" },
  { tag: [t.invalid], color: "var(--bad)" },
]);

export interface EditorProps {
  value: string;
  onChange?: (v: string) => void;
  lang?: Lang;
  readOnly?: boolean;
  placeholder?: string;
  minHeight?: string;
  height?: string;
  wrap?: boolean;
  lineNumbers?: boolean;
  extensions?: Extension[];
}

export default function Editor({ value, onChange, lang = "text", readOnly, placeholder, minHeight = "320px", height, wrap = false, lineNumbers = true, extensions = [] }: EditorProps) {
  const exts = useMemo(
    () => [theme, syntaxHighlighting(highlight), ...langExt(lang), ...(wrap ? [EditorView.lineWrapping] : []), ...extensions],
    [lang, wrap, extensions],
  );
  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      extensions={exts}
      readOnly={readOnly}
      editable={!readOnly}
      placeholder={placeholder}
      theme="none"
      height={height}
      minHeight={minHeight}
      basicSetup={{ lineNumbers, foldGutter: lineNumbers, highlightActiveLine: !readOnly, highlightActiveLineGutter: !readOnly, autocompletion: false, searchKeymap: true }}
      className="h-full"
    />
  );
}
