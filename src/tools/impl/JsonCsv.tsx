"use client";

import { useCallback, useState } from "react";
import Papa from "papaparse";
import type { ToolProps } from "..";
import { flatten, parseJson, unflatten } from "@/lib/json";
import { Select, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import { setPref } from "@/lib/storage";

const JSON_SAMPLE = `[
  { "id": 1, "name": "Ada Lovelace", "email": "ada@example.com", "address": { "city": "London", "zip": "N1" }, "active": true },
  { "id": 2, "name": "Alan Turing", "email": "alan@example.com", "address": { "city": "Wilmslow", "zip": "SK9" }, "active": false },
  { "id": 3, "name": "Grace Hopper", "email": "grace@example.com", "address": { "city": "Arlington", "zip": "22201" }, "active": true }
]`;
const CSV_SAMPLE = `id,name,email,address.city,address.zip,active
1,Ada Lovelace,ada@example.com,London,N1,true
2,Alan Turing,alan@example.com,Wilmslow,SK9,false
3,Grace Hopper,grace@example.com,Arlington,22201,true`;

const DELIMS = [[",", "Comma"], [";", "Semicolon"], ["\t", "Tab"], ["|", "Pipe"]] as const;

export default function JsonCsv({ preset }: ToolProps) {
  const [dir, setDir] = useState((preset?.dir as string) ?? "json-csv");
  const [delim, setDelim] = useState<string>(",");
  const [flat, setFlat] = useState(true);
  const [nest, setNest] = useState(true);
  const [typed, setTyped] = useState(true);

  const run = useCallback(
    (input: string) => {
      if (dir === "json-csv") {
        let data = parseJson(input);
        if (!Array.isArray(data)) data = [data];
        const rows = (data as unknown[]).map((r) => (flat ? flatten(r) : r && typeof r === "object" ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v && typeof v === "object" ? JSON.stringify(v) : v])) : { value: r }));
        const out = Papa.unparse(rows as object[], { delimiter: delim });
        return { output: out, note: { kind: "ok" as const, text: `${rows.length} rows · ${out.split("\n")[0].split(delim).length} columns` } };
      }
      const res = Papa.parse<Record<string, unknown>>(input.trim(), { header: true, delimiter: delim === "," ? "" : delim, dynamicTyping: typed, skipEmptyLines: true });
      const rows = nest ? res.data.map(unflatten) : res.data;
      const errs = res.errors.slice(0, 3).map((e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`);
      return {
        output: JSON.stringify(rows, null, 2),
        note: errs.length ? { kind: "error" as const, text: errs.join(" · ") } : { kind: "ok" as const, text: `${rows.length} rows converted` },
      };
    },
    [dir, delim, flat, nest, typed],
  );

  const isJ = dir === "json-csv";
  return (
    <Transform
      key={dir}
      id={`json-csv:${dir}`}
      sample={isJ ? JSON_SAMPLE : CSV_SAMPLE}
      run={run}
      inputLang={isJ ? "json" : "text"}
      outputLang={isJ ? "text" : "json"}
      inputTitle={isJ ? "JSON" : "CSV"}
      outputTitle={isJ ? "CSV" : "JSON"}
      downloadName={isJ ? "data.csv" : "data.json"}
      accept={isJ ? ".json" : ".csv,.tsv,.txt"}
      onSwap={(out) => {
        const next = isJ ? "csv-json" : "json-csv";
        setPref(`input:json-csv:${next}`, out);
        setDir(next);
      }}
      options={
        <>
          <Select value={dir} onChange={setDir} options={[["json-csv", "JSON → CSV"], ["csv-json", "CSV → JSON"]]} />
          <Select label="Delimiter" value={delim} onChange={setDelim} options={DELIMS} />
          {isJ ? <Toggle checked={flat} onChange={setFlat} label="Flatten nested objects" /> : (
            <>
              <Toggle checked={typed} onChange={setTyped} label="Detect numbers & booleans" />
              <Toggle checked={nest} onChange={setNest} label="Rebuild nested keys (a.b)" />
            </>
          )}
        </>
      }
    />
  );
}
