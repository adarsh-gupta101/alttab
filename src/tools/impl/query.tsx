"use client";

import { useDeferredValue, useEffect, useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { parseJson } from "@/lib/json";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, Pane, Status, TextInput, Toggle } from "@/components/ui/kit";

type Lang = "jsonpath" | "jq" | "xpath" | "css";

const JSON_DOC = `{
  "store": {
    "book": [
      { "category": "reference", "author": "Nigel Rees", "title": "Sayings of the Century", "price": 8.95 },
      { "category": "fiction", "author": "Evelyn Waugh", "title": "Sword of Honour", "price": 12.99 },
      { "category": "fiction", "author": "Herman Melville", "title": "Moby Dick", "isbn": "0-553-21311-3", "price": 8.99 },
      { "category": "fiction", "author": "J. R. R. Tolkien", "title": "The Lord of the Rings", "isbn": "0-395-19395-8", "price": 22.99 }
    ],
    "bicycle": { "color": "red", "price": 19.95 }
  },
  "expensive": 10
}`;
const XML_DOC = `<?xml version="1.0"?>
<library>
  <book id="b1" lang="en"><title>Dune</title><author>Frank Herbert</author><price>9.99</price></book>
  <book id="b2" lang="fr"><title>L'Étranger</title><author>Albert Camus</author><price>7.50</price></book>
  <book id="b3" lang="en"><title>Neuromancer</title><author>William Gibson</author><price>12.00</price></book>
</library>`;
const HTML_DOC = `<nav class="top">
  <a href="/" class="active">Home</a>
  <a href="/docs">Docs</a>
  <a href="https://github.com" target="_blank" rel="noopener">GitHub</a>
</nav>
<main>
  <article class="post featured" data-id="1"><h2>Hello</h2><p>First <em>post</em>.</p></article>
  <article class="post" data-id="2"><h2>World</h2><p>Second post.</p></article>
  <ul id="list"><li>one</li><li class="done">two</li><li>three</li></ul>
</main>`;

const EXAMPLES: Record<Lang, [string, string][]> = {
  jsonpath: [["$.store.book[*].author", "All authors"], ["$..price", "Every price"], ["$.store.book[?(@.price < 10)].title", "Books under 10"], ["$.store.book[-1:]", "Last book"], ["$..book[?(@.isbn)]", "Books with ISBN"], ["$.store.*", "Everything in store"]],
  jq: [[".store.book[].author", "All authors"], ["[.store.book[] | select(.price < 10) | .title]", "Books under 10"], [".store.book | map(.price) | add", "Sum of prices"], [".store.book | group_by(.category) | map({category: .[0].category, count: length})", "Count per category"], ["[.. | .price? // empty]", "Every price"], [".store.book | sort_by(-.price) | .[0]", "Most expensive"]],
  xpath: [["//book/title", "All titles"], ["//book[@lang='en']/title/text()", "English titles"], ["//book[price > 9]/@id", "IDs of books over 9"], ["count(//book)", "Number of books"], ["//author[contains(., 'Gibson')]/..", "Book by Gibson"], ["sum(//price)", "Total price"]],
  css: [["a", "All links"], ["nav a.active", "Active nav link"], ["a[target=_blank]", "Links opening a new tab"], ["article.post:not(.featured) h2", "Non-featured post titles"], ["li:nth-child(odd)", "Odd list items"], ["[data-id]", "Elements with data-id"]],
};

async function evaluate(lang: Lang, doc: string, q: string, raw: boolean): Promise<{ out: string; count: number }> {
  if (lang === "jsonpath") {
    const { JSONPath } = await import("jsonpath-plus");
    const r = JSONPath({ path: q, json: parseJson(doc) as object, wrap: true });
    return { out: JSON.stringify(r, null, 2), count: (r as unknown[]).length };
  }
  if (lang === "jq") {
    const jq = await import("jq-wasm");
    let res: { stdout: string; stderr: string; exitCode: number };
    try {
      res = await jq.raw(parseJson(doc) as object, q, raw ? ["-r"] : []);
    } catch (e) {
      throw new Error(((e as { stderr?: string }).stderr || (e as Error).message).trim());
    }
    if (res.exitCode !== 0) throw new Error(res.stderr.trim() || "jq error");
    const out = res.stdout.trim();
    return { out, count: out ? out.split("\n").length : 0 };
  }
  if (lang === "xpath") {
    const d = new DOMParser().parseFromString(doc, /^\s*<\?xml|^\s*<[\w-]+[^>]*xmlns/.test(doc) || !/<html|<body|<div/i.test(doc) ? "application/xml" : "text/html");
    if (d.querySelector("parsererror")) throw new Error("The XML is not well-formed.");
    const r = d.evaluate(q, d, null, XPathResult.ANY_TYPE, null);
    if (r.resultType === XPathResult.NUMBER_TYPE) return { out: String(r.numberValue), count: 1 };
    if (r.resultType === XPathResult.STRING_TYPE) return { out: r.stringValue, count: 1 };
    if (r.resultType === XPathResult.BOOLEAN_TYPE) return { out: String(r.booleanValue), count: 1 };
    const nodes: string[] = [];
    let n = r.iterateNext();
    while (n) {
      nodes.push(n.nodeType === Node.ATTRIBUTE_NODE ? `${n.nodeName}="${n.nodeValue}"` : n.nodeType === Node.TEXT_NODE ? (n.nodeValue ?? "") : new XMLSerializer().serializeToString(n));
      n = r.iterateNext();
    }
    return { out: nodes.join("\n"), count: nodes.length };
  }
  const d = new DOMParser().parseFromString(doc, "text/html");
  const els = Array.from(d.body.querySelectorAll(q));
  return { out: els.map((e) => (raw ? e.textContent?.trim() ?? "" : e.outerHTML)).join("\n"), count: els.length };
}

export default function Query({ preset }: ToolProps) {
  const lang = (preset?.lang as Lang) ?? "jsonpath";
  const [doc, setDoc] = usePref(`query:${lang}:doc`, lang === "xpath" ? XML_DOC : lang === "css" ? HTML_DOC : JSON_DOC);
  const [q, setQ] = usePref(`query:${lang}:q`, EXAMPLES[lang][lang === "css" ? 1 : 2][0]);
  const [raw, setRaw] = useState(false);
  const dd = useDeferredValue(doc);
  const dq = useDeferredValue(q);
  const [res, setRes] = useState<{ out?: string; count?: number; error?: string }>({});

  useEffect(() => {
    let c = false;
    if (!dq.trim()) return setRes({});
    evaluate(lang, dd, dq, raw).then((r) => !c && setRes(r), (e) => !c && setRes({ error: String(e?.message ?? e) }));
    return () => {
      c = true;
    };
  }, [lang, dd, dq, raw]);

  const docLang = lang === "xpath" ? "xml" : lang === "css" ? "html" : "json";
  const label = { jsonpath: "JSONPath", jq: "jq filter", xpath: "XPath", css: "CSS selector" }[lang];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-surface p-3 shadow-card">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-semibold whitespace-nowrap text-muted">{label}</span>
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} className="!h-10 flex-1 font-mono !text-[14px]" spellCheck={false} />
          {(lang === "jq" || lang === "css") && <Toggle checked={raw} onChange={setRaw} label={lang === "jq" ? "Raw output (-r)" : "Text only"} />}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {EXAMPLES[lang].map(([ex, l]) => (
            <button key={ex} onClick={() => setQ(ex)} title={ex} className={clsx("rounded-full border px-2.5 py-0.5 text-[12px] transition", q === ex ? "border-accent bg-accent-soft" : "border-border hover:border-border-strong")}>{l}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title={docLang.toUpperCase()} bodyClassName="h-[460px] overflow-auto"><CodeEditor value={doc} onChange={setDoc} lang={docLang} minHeight="460px" /></Pane>
        <Pane title={res.count !== undefined ? `${res.count} result${res.count === 1 ? "" : "s"}` : "Result"} actions={res.out && <CopyButton text={res.out} />} bodyClassName="h-[460px] overflow-auto">
          {res.error ? <div className="p-3"><Status kind="error">{res.error}</Status></div> : <CodeEditor value={res.out ?? ""} readOnly lang={lang === "jsonpath" || (lang === "jq" && !raw) ? "json" : lang === "css" && !raw ? "html" : lang === "xpath" ? "xml" : "text"} minHeight="460px" />}
        </Pane>
      </div>
      {lang === "jq" && <p className="text-xs text-faint">Runs the real jq 1.8 compiled to WebAssembly, entirely in your browser.</p>}
    </div>
  );
}
