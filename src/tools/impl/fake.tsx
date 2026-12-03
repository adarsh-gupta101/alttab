"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { RefreshCw } from "lucide-react";
import { Button, CodeEditor, CopyButton, DownloadButton, NumberInput, Pane, Segmented, Select, TextInput } from "@/components/ui/kit";
import { sqlLiteral } from "@/lib/sqlDdl";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Faker = any;

const FIELDS: [string, string, (f: Faker) => unknown][] = [
  ["id", "Sequential ID", () => 0],
  ["uuid", "UUID", (f) => f.string.uuid()],
  ["firstName", "First name", (f) => f.person.firstName()],
  ["lastName", "Last name", (f) => f.person.lastName()],
  ["fullName", "Full name", (f) => f.person.fullName()],
  ["email", "Email", (f) => f.internet.email().toLowerCase()],
  ["username", "Username", (f) => f.internet.username()],
  ["phone", "Phone", (f) => f.phone.number()],
  ["jobTitle", "Job title", (f) => f.person.jobTitle()],
  ["company", "Company", (f) => f.company.name()],
  ["street", "Street address", (f) => f.location.streetAddress()],
  ["city", "City", (f) => f.location.city()],
  ["state", "State", (f) => f.location.state()],
  ["zip", "Postal code", (f) => f.location.zipCode()],
  ["country", "Country", (f) => f.location.country()],
  ["lat", "Latitude", (f) => f.location.latitude()],
  ["lng", "Longitude", (f) => f.location.longitude()],
  ["birthdate", "Birth date", (f) => f.date.birthdate({ min: 18, max: 80, mode: "age" }).toISOString().slice(0, 10)],
  ["createdAt", "Recent timestamp", (f) => f.date.recent({ days: 90 }).toISOString()],
  ["age", "Age", (f) => f.number.int({ min: 18, max: 80 })],
  ["price", "Price", (f) => Number(f.commerce.price({ min: 5, max: 500 }))],
  ["product", "Product name", (f) => f.commerce.productName()],
  ["sku", "SKU", (f) => f.string.alphanumeric({ length: 8, casing: "upper" })],
  ["iban", "IBAN", (f) => f.finance.iban()],
  ["creditCard", "Test card number", (f) => f.finance.creditCardNumber()],
  ["currency", "Currency code", (f) => f.finance.currencyCode()],
  ["ip", "IPv4", (f) => f.internet.ipv4()],
  ["url", "URL", (f) => f.internet.url()],
  ["avatar", "Avatar URL", (f) => f.image.avatar()],
  ["color", "Hex colour", (f) => f.color.rgb()],
  ["boolean", "Boolean", (f) => f.datatype.boolean()],
  ["status", "Status", (f) => f.helpers.arrayElement(["active", "pending", "suspended"])],
  ["sentence", "Sentence", (f) => f.lorem.sentence()],
  ["paragraph", "Paragraph", (f) => f.lorem.paragraph()],
];

const LOCALES: [string, string][] = [["en", "English (US)"], ["en_GB", "English (UK)"], ["en_IN", "English (India)"], ["de", "German"], ["fr", "French"], ["es", "Spanish"], ["it", "Italian"], ["pt_BR", "Portuguese (BR)"], ["nl", "Dutch"], ["ja", "Japanese"], ["zh_CN", "Chinese"], ["ko", "Korean"]];

const LOADERS: Record<string, () => Promise<{ faker: Faker }>> = {
  en: () => import("@faker-js/faker/locale/en"),
  en_GB: () => import("@faker-js/faker/locale/en_GB"),
  en_IN: () => import("@faker-js/faker/locale/en_IN"),
  de: () => import("@faker-js/faker/locale/de"),
  fr: () => import("@faker-js/faker/locale/fr"),
  es: () => import("@faker-js/faker/locale/es"),
  it: () => import("@faker-js/faker/locale/it"),
  pt_BR: () => import("@faker-js/faker/locale/pt_BR"),
  nl: () => import("@faker-js/faker/locale/nl"),
  ja: () => import("@faker-js/faker/locale/ja"),
  zh_CN: () => import("@faker-js/faker/locale/zh_CN"),
  ko: () => import("@faker-js/faker/locale/ko"),
};

export default function Fake() {
  const [selected, setSelected] = useState(["id", "fullName", "email", "phone", "city", "country", "createdAt"]);
  const [count, setCount] = useState(10);
  const [locale, setLocale] = useState("en");
  const [format, setFormat] = useState<"json" | "csv" | "sql" | "ndjson">("json");
  const [table, setTable] = useState("users");
  const [seed, setSeed] = useState("");
  const [out, setOut] = useState("");

  const generate = useCallback(async () => {
    const f: Faker = (await LOADERS[locale]()).faker;
    if (seed) f.seed(Number(seed) || [...seed].reduce((a, c) => a + c.charCodeAt(0), 0));
    else f.seed();
    const n = Math.max(1, Math.min(count || 1, 10000));
    const fields = FIELDS.filter(([k]) => selected.includes(k));
    const rows = Array.from({ length: n }, (_, i) => Object.fromEntries(fields.map(([k, , fn]) => [k, k === "id" ? i + 1 : fn(f)])));
    if (format === "json") setOut(JSON.stringify(rows, null, 2));
    else if (format === "ndjson") setOut(rows.map((r) => JSON.stringify(r)).join("\n"));
    else if (format === "csv") {
      const Papa = (await import("papaparse")).default;
      setOut(Papa.unparse(rows));
    } else {
      const cols = fields.map(([k]) => k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()));
      setOut(`INSERT INTO ${table} (${cols.join(", ")}) VALUES\n${rows.map((r) => `  (${Object.values(r).map((v) => sqlLiteral(v)).join(", ")})`).join(",\n")};\n`);
    }
  }, [selected, count, locale, format, table, seed]);

  useEffect(() => {
    generate();
  }, [generate]);

  const toggle = (k: string) => setSelected((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const ext = { json: "json", csv: "csv", sql: "sql", ndjson: "jsonl" }[format];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <NumberInput label="Rows" value={count} onChange={setCount} min={1} max={10000} />
          <Select value={locale} onChange={setLocale} options={LOCALES} />
          <Segmented value={format} onChange={setFormat} options={[["json", "JSON"], ["csv", "CSV"], ["sql", "SQL"], ["ndjson", "NDJSON"]]} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {format === "sql" && <label className="flex items-center gap-2"><span className="text-[12px] text-muted">Table</span><TextInput value={table} onChange={(e) => setTable(e.target.value)} className="w-28" /></label>}
          <label className="flex items-center gap-2"><span className="text-[12px] text-muted">Seed</span><TextInput value={seed} onChange={(e) => setSeed(e.target.value)} className="w-28" placeholder="random" /></label>
          <Button variant="primary" onClick={generate}><RefreshCw className="h-3.5 w-3.5" /> Regenerate</Button>
        </div>
        <Pane title={`Fields (${selected.length})`}>
          <div className="flex flex-wrap gap-1.5 p-3">
            {FIELDS.map(([k, label]) => (
              <button key={k} onClick={() => toggle(k)} className={clsx("rounded-full border px-2.5 py-1 text-[12px] transition", selected.includes(k) ? "border-accent/50 bg-accent-soft" : "border-border text-faint hover:text-fg")}>
                {label}
              </button>
            ))}
          </div>
        </Pane>
        <p className="text-xs text-faint">Generated locally with Faker. Use a seed to get the same data every time.</p>
      </div>
      <Pane title="Output" actions={<><CopyButton text={out} /><DownloadButton data={out} filename={`fake-data.${ext}`} /></>} bodyClassName="h-[560px] overflow-auto">
        <CodeEditor value={out} readOnly lang={format === "json" ? "json" : format === "sql" ? "sql" : "text"} minHeight="560px" />
      </Pane>
    </div>
  );
}
