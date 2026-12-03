"use client";

import { useCallback, useState } from "react";
import type { ToolProps } from "..";
import { parseJson } from "@/lib/json";
import { emit, type Lang } from "@/lib/jsonTypes";
import { usePref } from "@/lib/storage";
import { Select, TextInput, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import { langFor } from "@/components/ui/Editor";

const SAMPLE = `{
  "id": 1024,
  "user_name": "ada",
  "email": "ada@example.com",
  "isActive": true,
  "score": 98.6,
  "tags": ["admin", "beta"],
  "profile": {
    "displayName": "Ada Lovelace",
    "avatarUrl": null,
    "address": { "city": "London", "postcode": "N1 9GU" }
  },
  "orders": [
    { "orderId": "A-1", "total": 120.5, "items": [{ "sku": "KB-01", "qty": 1 }] },
    { "orderId": "A-2", "total": 42, "coupon": "WINTER", "items": [] }
  ]
}`;

const LANGS: [Lang, string, string][] = [
  ["typescript", "TypeScript", "ts"], ["zod", "Zod", "ts"], ["java", "Java", "java"], ["kotlin", "Kotlin", "kt"], ["csharp", "C#", "cs"],
  ["python", "Python dataclass", "py"], ["pydantic", "Pydantic", "py"], ["go", "Go", "go"], ["rust", "Rust", "rs"], ["swift", "Swift", "swift"],
  ["dart", "Dart", "dart"], ["php", "PHP", "php"],
];

export default function JsonTypes({ preset }: ToolProps) {
  const [lang, setLang] = useState<Lang>((preset?.lang as Lang) ?? "typescript");
  const [rootName, setRootName] = usePref("types:root", "Root");
  const [tsStyle, setTsStyle] = useState<"interface" | "type">("interface");
  const [javaStyle, setJavaStyle] = useState<"class" | "lombok" | "record">("lombok");
  const [readonly, setReadonly] = useState(false);
  const [allOptional, setAllOptional] = useState(false);

  const run = useCallback(
    (input: string) => {
      const data = parseJson(input);
      return { output: emit(lang, data, { rootName: rootName || "Root", tsStyle, javaStyle, readonly, allOptional }) };
    },
    [lang, rootName, tsStyle, javaStyle, readonly, allOptional],
  );

  const ext = LANGS.find((l) => l[0] === lang)![2];

  return (
    <Transform
      id="json-types"
      sample={SAMPLE}
      run={run}
      inputLang="json"
      outputLang={langFor(lang)}
      inputTitle="JSON sample"
      outputTitle={LANGS.find((l) => l[0] === lang)![1]}
      downloadName={`${rootName || "Root"}.${ext}`}
      accept=".json"
      options={
        <>
          <Select value={lang} onChange={setLang} options={LANGS.map(([v, l]) => [v, l] as [Lang, string])} />
          <label className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-muted">Root name</span>
            <TextInput value={rootName} onChange={(e) => setRootName(e.target.value)} className="w-28" />
          </label>
          {lang === "typescript" && <Select value={tsStyle} onChange={setTsStyle} options={[["interface", "interface"], ["type", "type alias"]]} />}
          {lang === "java" && <Select value={javaStyle} onChange={setJavaStyle} options={[["lombok", "Lombok @Data"], ["class", "Getters & setters"], ["record", "Java record"]]} />}
          {(lang === "typescript" || lang === "php") && <Toggle checked={readonly} onChange={setReadonly} label="readonly" />}
          <Toggle checked={allOptional} onChange={setAllOptional} label="All optional" />
        </>
      }
    />
  );
}
