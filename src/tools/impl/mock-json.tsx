"use client";

import { useCallback, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

/* eslint-disable @typescript-eslint/no-explicit-any */

const SAMPLE = `{
  "page": 1,
  "total": "{{number.int({\\"min\\": 40, \\"max\\": 90})}}",
  "data": [
    "{{repeat(5)}}",
    {
      "id": "{{string.uuid}}",
      "name": "{{person.fullName}}",
      "email": "{{internet.email}}",
      "avatar": "{{image.avatar}}",
      "role": "{{helpers.arrayElement([\\"admin\\", \\"editor\\", \\"viewer\\"])}}",
      "active": "{{datatype.boolean}}",
      "balance": "{{finance.amount}}",
      "joined": "{{date.past}}",
      "address": { "city": "{{location.city}}", "country": "{{location.countryCode}}" },
      "tags": ["{{repeat(2)}}", "{{word.noun}}"]
    }
  ]
}`;

const HELP = [
  ["{{person.fullName}}", "Names"], ["{{internet.email}}", "Emails"], ["{{string.uuid}}", "UUIDs"], ["{{number.int({\"min\":1,\"max\":10})}}", "Integers"],
  ["{{date.recent}}", "Dates"], ["{{lorem.sentence}}", "Text"], ["{{helpers.arrayElement([\"a\",\"b\"])}}", "Pick one"], ["[\"{{repeat(10)}}\", {…}]", "Repeat an item"],
];

export default function MockJson() {
  const [n, setN] = useState(0);
  const run = useCallback(
    async (input: string) => {
      void n;
      const { faker } = await import("@faker-js/faker");
      const tpl = JSON.parse(input);
      const fill = (v: any): any => {
        if (Array.isArray(v)) {
          const m = typeof v[0] === "string" && v[0].match(/^\{\{repeat\((\d+)(?:,\s*(\d+))?\)\}\}$/);
          if (m) {
            const count = m[2] ? faker.number.int({ min: +m[1], max: +m[2] }) : +m[1];
            return Array.from({ length: count }, () => fill(v[1]));
          }
          return v.map(fill);
        }
        if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]));
        if (typeof v === "string" && v.includes("{{")) {
          const whole = v.match(/^\{\{([\w.]+)(\(.*\))?\}\}$/);
          if (whole) {
            const fn = whole[1].split(".").reduce((o: any, k) => o?.[k], faker);
            if (typeof fn === "function") {
              const args = whole[2] ? JSON.parse(`[${whole[2].slice(1, -1)}]`) : [];
              const r = fn(...args);
              return r instanceof Date ? r.toISOString() : typeof r === "string" && /^-?\d+(\.\d+)?$/.test(r) && whole[1].startsWith("finance.amount") ? Number(r) : r;
            }
          }
          return faker.helpers.fake(v);
        }
        return v;
      };
      return { output: JSON.stringify(fill(tpl), null, 2) };
    },
    [n],
  );
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
        <span className="mr-1 font-medium">Placeholders:</span>
        {HELP.map(([code, label]) => (
          <code key={code} title={label} className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[11.5px]">{code}</code>
        ))}
      </div>
      <Transform
        id="mock-json"
        sample={SAMPLE}
        run={run}
        inputLang="json"
        outputLang="json"
        inputTitle="Template"
        outputTitle="Generated JSON"
        downloadName="mock.json"
        options={<Button size="sm" variant="primary" onClick={() => setN(n + 1)}><RefreshCw className="h-3.5 w-3.5" /> Regenerate</Button>}
      />
    </div>
  );
}
