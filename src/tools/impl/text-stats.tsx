"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { ToolProps } from "..";
import { usePref } from "@/lib/storage";
import { CopyButton, Pane, Segmented, TextArea, Toggle } from "@/components/ui/kit";

const STOP = new Set("the a an and or but of to in on at for with is are was were be been it this that as by from not no yes you i we they he she his her their our your my me us them so if then than there here what which who when where why how all any can will just do does did has have had".split(" "));

function syllables(w: string) {
  const s = w.toLowerCase().replace(/[^a-z]/g, "");
  if (s.length <= 3) return 1;
  return Math.max(1, (s.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g) ?? []).length);
}

export default function TextStats({ preset }: ToolProps) {
  const focus = (preset?.focus as string) ?? "count";
  const [text, setText] = usePref("stats:text", "alttab is a collection of developer tools that run entirely in your browser. Nothing you paste is uploaded anywhere.\n\nPaste an essay, a commit message or a log line here to see how long it is in characters, bytes, words and lines, and how long it takes to read.");
  const [tab, setTab] = useState<"words" | "chars">("words");
  const [skipStop, setSkipStop] = useState(true);
  const [limit, setLimit] = useState(focus === "count" ? 280 : 0);
  const d = useDeferredValue(text);

  const s = useMemo(() => {
    const graphemes = "Segmenter" in Intl ? Array.from(new Intl.Segmenter().segment(d)).length : Array.from(d).length;
    const wordList = d.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
    const sentences = d.split(/[.!?]+(?:\s|$)/).filter((x) => x.trim()).length;
    const syl = wordList.reduce((n, w) => n + syllables(w), 0);
    const flesch = wordList.length && sentences ? 206.835 - 1.015 * (wordList.length / sentences) - 84.6 * (syl / wordList.length) : 0;
    const freq = new Map<string, number>();
    wordList.forEach((w) => {
      const k = w.toLowerCase();
      if (!skipStop || !STOP.has(k)) freq.set(k, (freq.get(k) ?? 0) + 1);
    });
    const chars = new Map<string, number>();
    for (const c of d) if (!/\s/.test(c)) chars.set(c, (chars.get(c) ?? 0) + 1);
    return {
      chars: graphemes,
      codePoints: Array.from(d).length,
      noSpaces: d.replace(/\s/g, "").length,
      bytes: new TextEncoder().encode(d).length,
      utf16: d.length,
      words: wordList.length,
      unique: new Set(wordList.map((w) => w.toLowerCase())).size,
      sentences,
      paragraphs: d.split(/\n\s*\n/).filter((p) => p.trim()).length,
      lines: d ? d.split(/\r?\n/).length : 0,
      readMin: wordList.length / 230,
      speakMin: wordList.length / 140,
      avgWord: wordList.length ? wordList.reduce((n, w) => n + w.length, 0) / wordList.length : 0,
      longest: wordList.reduce((a, w) => (w.length > a.length ? w : a), ""),
      flesch,
      topWords: [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30),
      topChars: [...chars.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30),
    };
  }, [d, skipStop]);

  const fmtMin = (m: number) => (m < 1 ? `${Math.max(1, Math.round(m * 60))} sec` : `${Math.floor(m)} min ${Math.round((m % 1) * 60)} sec`);
  const grade = s.flesch >= 80 ? "Very easy" : s.flesch >= 60 ? "Plain English" : s.flesch >= 50 ? "Fairly difficult" : s.flesch >= 30 ? "Difficult" : "Very difficult";
  const big: [string, string | number][] = [["Characters", s.chars], ["Words", s.words], ["Lines", s.lines], ["Bytes (UTF-8)", s.bytes]];
  const rows: [string, string | number][] = [
    ["Characters without spaces", s.noSpaces], ["Unicode code points", s.codePoints], ["UTF-16 length (JS .length)", s.utf16], ["Unique words", s.unique], ["Sentences", s.sentences], ["Paragraphs", s.paragraphs],
    ["Reading time (230 wpm)", fmtMin(s.readMin)], ["Speaking time (140 wpm)", fmtMin(s.speakMin)], ["Average word length", s.avgWord.toFixed(1)], ["Longest word", s.longest || "-"], ["Flesch reading ease", `${s.flesch.toFixed(0)} (${grade})`],
  ];
  const LIMITS: [number, string][] = [[0, "No limit"], [280, "X / Twitter 280"], [160, "Meta description 160"], [60, "Title tag 60"], [72, "Commit header 72"], [2200, "Instagram 2,200"], [3000, "LinkedIn 3,000"]];
  const over = limit && s.chars > limit;

  const top = tab === "words" ? s.topWords : s.topChars;
  const max = top[0]?.[1] ?? 1;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {big.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-border bg-surface p-4 shadow-card">
            <div className="text-[11px] tracking-wide text-faint uppercase">{k}</div>
            <div className="mt-1 text-3xl font-bold tabular-nums">{typeof v === "number" ? v.toLocaleString() : v}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {LIMITS.map(([n, l]) => (
              <button key={n} onClick={() => setLimit(n)} className={`rounded-full border px-2.5 py-0.5 text-[12px] ${limit === n ? "border-accent bg-accent-soft" : "border-border"}`}>{l}</button>
            ))}
          </div>
          <Pane title={limit ? <span className={over ? "text-bad" : ""}>{s.chars.toLocaleString()} / {limit.toLocaleString()} {over ? `(${(s.chars - limit).toLocaleString()} over)` : `(${(limit - s.chars).toLocaleString()} left)`}</span> : "Text"} actions={<CopyButton text={text} />}>
            <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={14} className="font-sans !text-[14.5px]" />
            {limit > 0 && <div className="h-1 bg-surface-3"><div className={over ? "h-full bg-bad" : "h-full bg-accent"} style={{ width: `${Math.min(100, (s.chars / limit) * 100)}%` }} /></div>}
          </Pane>
        </div>
        <div className="space-y-4">
          <Pane title="Details">
            <table className="w-full text-[13px]"><tbody>{rows.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="px-3.5 py-1.5 text-muted">{k}</td><td className="px-3.5 py-1.5 text-right font-medium tabular-nums">{typeof v === "number" ? v.toLocaleString() : v}</td></tr>)}</tbody></table>
          </Pane>
          <Pane title={<Segmented size="sm" value={tab} onChange={setTab} options={[["words", "Word frequency"], ["chars", "Character frequency"]]} />} actions={tab === "words" && <Toggle checked={skipStop} onChange={setSkipStop} label="Skip common words" />} bodyClassName="max-h-[320px] overflow-auto">
            <ul className="p-2">
              {top.map(([w, n]) => (
                <li key={w} className="relative flex justify-between px-2 py-1 text-[13px]">
                  <span className="absolute inset-y-0.5 left-0 rounded bg-accent-soft" style={{ width: `${(n / max) * 100}%` }} />
                  <span className="relative font-mono">{w === " " ? "␠" : w}</span>
                  <span className="relative tabular-nums text-muted">{n}</span>
                </li>
              ))}
            </ul>
          </Pane>
        </div>
      </div>
    </div>
  );
}
