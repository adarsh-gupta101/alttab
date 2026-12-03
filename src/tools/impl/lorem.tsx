"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, CopyButton, NumberInput, Pane, Segmented, Select, Toggle } from "@/components/ui/kit";

const WORDS = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum curabitur pretium tincidunt lacus nulla gravida orci a odio nullam varius turpis et commodo pharetra eros bibendum elit nec luctus magna felis sollicitudin mauris integer dignissim augue tempus fringilla ultricies ligula vestibulum ante primis faucibus cubilia curae donec vel justo vitae metus sagittis rhoncus aliquam erat volutpat morbi massa quam porta sem at imperdiet".split(" ");

function rand(n: number) {
  return Math.floor(Math.random() * n);
}
function sentence(min = 6, max = 16) {
  const n = min + rand(max - min);
  const w = Array.from({ length: n }, () => WORDS[rand(WORDS.length)]);
  if (n > 8) w[3 + rand(n - 6)] += ",";
  const s = w.join(" ");
  return s[0].toUpperCase() + s.slice(1) + ".";
}
function paragraph() {
  return Array.from({ length: 3 + rand(4) }, () => sentence()).join(" ");
}

export default function Lorem() {
  const [unit, setUnit] = useState<"paragraphs" | "sentences" | "words" | "list">("paragraphs");
  const [count, setCount] = useState(3);
  const [classic, setClassic] = useState(true);
  const [html, setHtml] = useState(false);
  const [tag, setTag] = useState("p");
  const [n, setN] = useState(0);

  const items = useMemo(() => {
    void n;
    const c = Math.max(1, Math.min(count || 1, 500));
    let out: string[];
    if (unit === "words") out = [Array.from({ length: c }, () => WORDS[rand(WORDS.length)]).join(" ")];
    else if (unit === "sentences") out = [Array.from({ length: c }, () => sentence()).join(" ")];
    else if (unit === "list") out = Array.from({ length: c }, () => sentence(3, 8).replace(/\.$/, ""));
    else out = Array.from({ length: c }, paragraph);
    if (classic && out[0]) out[0] = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. " + out[0].replace(/^\w/, (x) => x.toUpperCase());
    if (classic && unit === "words") out[0] = ["lorem", "ipsum", "dolor", "sit", "amet", ...out[0].split(" ").slice(5)].slice(0, c).join(" ");
    return out;
  }, [unit, count, classic, n]);

  const text = html
    ? unit === "list"
      ? `<ul>\n${items.map((i) => `  <li>${i}</li>`).join("\n")}\n</ul>`
      : items.map((p) => `<${tag}>${p}</${tag}>`).join("\n\n")
    : unit === "list"
      ? items.map((i) => `- ${i}`).join("\n")
      : items.join("\n\n");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <NumberInput value={count} onChange={setCount} min={1} max={500} />
        <Segmented value={unit} onChange={setUnit} options={[["paragraphs", "Paragraphs"], ["sentences", "Sentences"], ["words", "Words"], ["list", "List items"]]} />
        <Toggle checked={classic} onChange={setClassic} label="Start with “Lorem ipsum…”" />
        <Toggle checked={html} onChange={setHtml} label="HTML" />
        {html && unit !== "list" && <Select value={tag} onChange={setTag} options={[["p", "<p>"], ["div", "<div>"], ["span", "<span>"]]} />}
        <Button variant="primary" onClick={() => setN(n + 1)} className="ml-auto"><RefreshCw className="h-3.5 w-3.5" /> Regenerate</Button>
      </div>
      <Pane title={`${text.split(/\s+/).filter(Boolean).length} words · ${text.length} characters`} actions={<CopyButton text={text} size="md" />}>
        {html ? <pre className="p-5 font-mono text-[13px] whitespace-pre-wrap">{text}</pre> : <div className="space-y-4 p-6 text-[15px] leading-relaxed">{unit === "list" ? <ul className="list-disc pl-5">{items.map((i, k) => <li key={k}>{i}</li>)}</ul> : items.map((p, k) => <p key={k}>{p}</p>)}</div>}
      </Pane>
    </div>
  );
}
