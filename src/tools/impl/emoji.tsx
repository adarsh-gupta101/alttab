"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Search } from "lucide-react";
import { CopyButton } from "@/components/ui/kit";

/* Groups built from Unicode ranges; names come from the keyword list where we have one. */
const KEYWORDS: Record<string, string> = {
  "😀": "grin smile happy", "😂": "joy laugh tears lol", "🥲": "smile tear", "😊": "blush smile", "😍": "heart eyes love", "🤔": "think hmm", "😎": "cool sunglasses", "😭": "cry sob", "😡": "angry mad", "🤯": "mind blown",
  "🥳": "party celebrate", "😴": "sleep tired", "🙄": "eye roll", "😬": "grimace awkward", "🤖": "robot bot", "👻": "ghost", "💀": "skull dead", "👀": "eyes look", "🙏": "pray thanks please", "👍": "thumbs up ok yes",
  "👎": "thumbs down no", "👏": "clap applause", "💪": "muscle strong", "🤝": "handshake deal", "✌️": "peace victory", "👋": "wave hello bye", "🫡": "salute", "❤️": "heart love red", "🔥": "fire hot lit", "✨": "sparkles magic new",
  "⭐": "star", "🎉": "tada party celebrate", "✅": "check done yes", "❌": "cross no wrong", "⚠️": "warning caution", "🚀": "rocket launch ship deploy", "🐛": "bug", "🔧": "wrench fix tool", "🔨": "hammer build", "⚡": "zap fast performance",
  "🎨": "art style design", "📝": "memo docs write", "📦": "package build dependency", "♻️": "recycle refactor", "🔒": "lock security", "🔑": "key", "💡": "idea bulb", "🐳": "whale docker", "☕": "coffee java", "🐍": "snake python",
  "🦀": "crab rust", "🐹": "hamster go", "💎": "gem ruby", "🌐": "globe web internet", "📈": "chart up growth", "📉": "chart down", "🧪": "test lab", "🗑️": "trash delete", "💾": "save disk", "🧠": "brain think ai",
  "👨‍💻": "developer coder man", "👩‍💻": "developer coder woman", "🤷": "shrug", "🤦": "facepalm", "💯": "hundred perfect", "🆕": "new", "🚧": "construction wip", "🏷️": "label tag", "🔀": "merge shuffle", "⏪": "revert rewind",
};
const GROUPS: [string, [number, number][]][] = [
  ["Smileys & people", [[0x1f600, 0x1f64f], [0x1f910, 0x1f92f], [0x1f970, 0x1f97a], [0x1f44a, 0x1f450], [0x1f466, 0x1f478]]],
  ["Animals & nature", [[0x1f400, 0x1f43f], [0x1f330, 0x1f34f], [0x1f980, 0x1f9a2]]],
  ["Food & drink", [[0x1f350, 0x1f37f], [0x1f950, 0x1f96f]]],
  ["Travel & places", [[0x1f680, 0x1f6c5], [0x1f3e0, 0x1f3f0]]],
  ["Activities", [[0x1f380, 0x1f3c4], [0x26bd, 0x26be]]],
  ["Objects", [[0x1f4a1, 0x1f4ff], [0x1f50a, 0x1f53d], [0x1f9e0, 0x1f9ff]]],
  ["Symbols", [[0x2600, 0x26ff], [0x2700, 0x27bf], [0x2190, 0x21ff], [0x2200, 0x22ff], [0x2500, 0x257f]]],
];

function build() {
  const seen = new Set<string>();
  const out: { ch: string; group: string }[] = [];
  for (const [g, ranges] of GROUPS) {
    for (const [a, b] of ranges) {
      for (let cp = a; cp <= b; cp++) {
        const ch = String.fromCodePoint(cp);
        if (seen.has(ch) || !/\p{Extended_Pictographic}|\p{S}/u.test(ch)) continue;
        seen.add(ch);
        out.push({ ch, group: g });
      }
    }
  }
  for (const k of Object.keys(KEYWORDS)) if (!seen.has(k)) out.unshift({ ch: k, group: "Developer favourites" });
  return out;
}

export default function Emoji() {
  const all = useMemo(build, []);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState("🚀");
  const [recent, setRecent] = useState<string[]>([]);
  const s = q.trim().toLowerCase();
  const list = all.filter((e) => !s || (KEYWORDS[e.ch] ?? "").includes(s) || e.group.toLowerCase().includes(s) || e.ch === q.trim() || e.ch.codePointAt(0)!.toString(16).includes(s.replace(/^u\+/, "")));
  const groups = Array.from(new Set(list.map((e) => e.group)));
  const cps = Array.from(sel).map((c) => c.codePointAt(0)!);
  const pick = (ch: string) => {
    setSel(ch);
    navigator.clipboard?.writeText(ch);
    setRecent((r) => [ch, ...r.filter((x) => x !== ch)].slice(0, 16));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: rocket, bug, fire, check, arrow, U+1F680…" className="h-11 w-full rounded-xl border border-border bg-surface pl-10 text-sm outline-none focus:border-accent" />
        </div>
        {recent.length > 0 && <div className="flex flex-wrap gap-1 text-2xl">{recent.map((r) => <button key={r} onClick={() => pick(r)} className="rounded-lg p-1 hover:bg-surface-3">{r}</button>)}</div>}
        <div className="max-h-[560px] space-y-4 overflow-auto rounded-xl border border-border bg-surface p-3">
          {groups.map((g) => (
            <div key={g}>
              <div className="sticky top-0 bg-surface py-1 text-[11.5px] font-semibold tracking-wide text-muted uppercase">{g}</div>
              <div className="flex flex-wrap">
                {list.filter((e) => e.group === g).map((e) => <button key={e.ch} title={KEYWORDS[e.ch] ?? `U+${e.ch.codePointAt(0)!.toString(16).toUpperCase()}`} onClick={() => pick(e.ch)} className={clsx("grid h-10 w-10 place-items-center rounded-lg text-[22px] transition hover:scale-125 hover:bg-surface-3", sel === e.ch && "bg-accent-soft")}>{e.ch}</button>)}
              </div>
            </div>
          ))}
          {!list.length && <p className="py-10 text-center text-sm text-muted">No matches.</p>}
        </div>
      </div>
      <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-border bg-surface p-6 text-center shadow-card">
          <div className="text-7xl">{sel}</div>
          <p className="mt-2 text-[12px] text-muted">{KEYWORDS[sel] ?? "Click any symbol to copy it"}</p>
        </div>
        {[
          ["Character", sel], ["Code point", cps.map((c) => `U+${c.toString(16).toUpperCase()}`).join(" ")], ["HTML", cps.map((c) => `&#x${c.toString(16).toUpperCase()};`).join("")],
          ["JavaScript", cps.map((c) => `\\u{${c.toString(16).toUpperCase()}}`).join("")], ["CSS content", cps.map((c) => `\\${c.toString(16).toUpperCase()}`).join(" ")], ["URL-encoded", encodeURIComponent(sel)], ["Shortcode", `:${(KEYWORDS[sel] ?? "").split(" ")[0] || "?"}:`],
        ].map(([k, v]) => (
          <div key={k} className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-1.5 text-[12.5px]"><span className="text-muted">{k}</span><span className="flex items-center gap-1 font-mono">{v}<CopyButton text={v} label="" /></span></div>
        ))}
      </div>
    </div>
  );
}
