"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { cssToTailwind, tailwindToCss } from "@/lib/tailwind";
import { setPref } from "@/lib/storage";
import { TextInput } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

const CSS = `.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 24px 32px;
  margin: 0 auto;
  max-width: 28rem;
  border-radius: 12px;
  background-color: #ffffff;
  color: #1e293b;
  font-size: 14px;
  font-weight: 600;
  box-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);
  border-width: 1px;
  border-color: #e2e8f0;
}

.card:hover {
  background-color: #f8fafc;
}`;
const TW = `flex flex-col items-center gap-4 px-8 py-6 mx-auto max-w-md rounded-xl bg-white text-slate-800 text-sm font-semibold shadow border border-slate-200 hover:bg-slate-50 md:flex-row dark:bg-slate-900 bg-indigo-500/20 w-[350px]`;

export default function Tailwind({ preset }: ToolProps) {
  const [dir, setDir] = useState((preset?.dir as string) ?? "css-tw");
  const [selector, setSelector] = useState(".element");
  const run = useCallback(
    (input: string) => {
      if (dir === "tw-css") {
        const { css, unknown } = tailwindToCss(input, selector || ".element");
        return { output: css + "\n", note: unknown.length ? { kind: "info" as const, text: `Not recognised (plugins or custom config?): ${unknown.join(" ")}` } : undefined };
      }
      const res = cssToTailwind(input);
      const out = res.map((r) => `/* ${r.selector} */\n${r.classes.join(" ")}`).join("\n\n");
      const un = res.flatMap((r) => r.unmatched);
      return { output: out + "\n", note: un.length ? { kind: "info" as const, text: `${un.length} declaration(s) used arbitrary properties: ${un.slice(0, 4).join("; ")}` } : { kind: "ok" as const, text: "Every declaration mapped to a Tailwind utility." } };
    },
    [dir, selector],
  );
  const toCss = dir === "tw-css";
  return (
    <Transform
      key={dir}
      id={`tw:${dir}`}
      sample={toCss ? TW : CSS}
      run={run}
      inputLang={toCss ? "text" : "css"}
      outputLang={toCss ? "css" : "text"}
      inputTitle={toCss ? "Tailwind classes" : "CSS"}
      outputTitle={toCss ? "CSS" : "Tailwind classes"}
      wrap={toCss}
      downloadName={toCss ? "styles.css" : "classes.txt"}
      onSwap={(out) => {
        const next = toCss ? "css-tw" : "tw-css";
        setPref(`input:tw:${next}`, toCss ? out : out.replace(/\/\*.*?\*\/\n?/g, "").trim());
        setDir(next);
      }}
      options={
        toCss && (
          <label className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-muted">Selector</span>
            <TextInput value={selector} onChange={(e) => setSelector(e.target.value)} className="w-36 font-mono" />
          </label>
        )
      }
    />
  );
}
