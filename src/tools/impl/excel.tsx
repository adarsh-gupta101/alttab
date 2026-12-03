"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import type { ToolProps } from "..";
import { flatten, parseJson } from "@/lib/json";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, downloadBlob, DownloadButton, FileDrop, Pane, Status, TextInput, Toggle } from "@/components/ui/kit";

type Mode = "json-xlsx" | "csv-xlsx" | "xlsx-json" | "xlsx-csv";

const JSON_SAMPLE = `[
  { "id": 1, "name": "Ada Lovelace", "email": "ada@example.com", "joined": "2026-01-14", "plan": { "tier": "pro", "seats": 5 } },
  { "id": 2, "name": "Alan Turing", "email": "alan@example.com", "joined": "2026-03-02", "plan": { "tier": "free", "seats": 1 } }
]`;
const CSV_SAMPLE = `id,name,email,joined\n1,Ada Lovelace,ada@example.com,2026-01-14\n2,Alan Turing,alan@example.com,2026-03-02`;

function ToXlsx({ csv }: { csv: boolean }) {
  const [text, setText] = usePref(csv ? "xl:csv" : "xl:json", csv ? CSV_SAMPLE : JSON_SAMPLE);
  const [sheet, setSheet] = useState("Sheet1");
  const [flat, setFlat] = useState(true);
  const [err, setErr] = useState("");

  async function build() {
    setErr("");
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      if (csv) {
        const ws = XLSX.read(text, { type: "string", raw: false }).Sheets.Sheet1;
        XLSX.utils.book_append_sheet(wb, ws, sheet || "Sheet1");
      } else {
        const data = parseJson(text);
        // An object of arrays becomes one sheet per key.
        const sheets: [string, unknown[]][] = Array.isArray(data) ? [[sheet || "Sheet1", data]] : data && typeof data === "object" && Object.values(data).every(Array.isArray) ? (Object.entries(data) as [string, unknown[]][]) : [[sheet || "Sheet1", [data]]];
        for (const [name, rows] of sheets) {
          const r = rows.map((x) => (x && typeof x === "object" ? (flat ? flatten(x) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v && typeof v === "object" ? JSON.stringify(v) : v]))) : { value: x }));
          XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r), name.slice(0, 31));
        }
      }
      const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
      downloadBlob(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${sheet || "data"}.xlsx`);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          <span className="text-[12px] font-medium text-muted">Sheet name</span>
          <TextInput value={sheet} onChange={(e) => setSheet(e.target.value)} className="w-36" />
        </label>
        {!csv && <Toggle checked={flat} onChange={setFlat} label="Flatten nested objects into columns" />}
        <Button variant="primary" onClick={build} className="ml-auto">
          <Download className="h-4 w-4" /> Download .xlsx
        </Button>
      </div>
      <Pane title={csv ? "CSV" : "JSON (array of objects, or { sheetName: [...] })"} bodyClassName="h-[440px] overflow-auto">
        <CodeEditor value={text} onChange={setText} lang={csv ? "text" : "json"} minHeight="440px" />
      </Pane>
      {err && <Status kind="error">{err}</Status>}
    </div>
  );
}

function FromXlsx({ csv }: { csv: boolean }) {
  const [sheets, setSheets] = useState<{ name: string; json: unknown[]; csv: string }[]>([]);
  const [active, setActive] = useState(0);
  const [file, setFile] = useState("");
  const [err, setErr] = useState("");
  const [headers, setHeaders] = useState(true);

  async function load(files: File[]) {
    setErr("");
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await files[0].arrayBuffer(), { cellDates: true });
      setFile(files[0].name);
      setSheets(
        wb.SheetNames.map((name) => {
          const ws = wb.Sheets[name];
          return { name, json: XLSX.utils.sheet_to_json(ws, { header: headers ? undefined : 1, defval: null, raw: true }), csv: XLSX.utils.sheet_to_csv(ws) };
        }),
      );
      setActive(0);
    } catch (e) {
      setErr("Couldn't read that file: " + (e as Error).message);
    }
  }

  const cur = sheets[active];
  const out = cur ? (csv ? cur.csv : JSON.stringify(cur.json, null, 2)) : "";
  const all = !csv && sheets.length > 1 ? JSON.stringify(Object.fromEntries(sheets.map((s) => [s.name, s.json])), null, 2) : "";

  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept=".xlsx,.xls,.xlsm,.ods,.csv">
        <p className="text-sm font-medium">{file || "Drop an Excel file (.xlsx, .xls, .ods)"}</p>
        <p className="text-xs text-muted">Read locally with SheetJS. Nothing is uploaded.</p>
      </FileDrop>
      {!csv && <Toggle checked={headers} onChange={setHeaders} label="First row is a header (uncheck for arrays of rows)" />}
      {err && <Status kind="error">{err}</Status>}
      {cur && (
        <>
          {sheets.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {sheets.map((s, i) => (
                <button key={s.name} onClick={() => setActive(i)} className={`rounded-lg border px-3 py-1 text-[13px] ${i === active ? "border-accent bg-accent-soft" : "border-border"}`}>
                  {s.name} <span className="text-faint">({s.json.length})</span>
                </button>
              ))}
            </div>
          )}
          <Pane
            title={`${cur.name} · ${cur.json.length} rows`}
            actions={
              <>
                {all && <CopyButton text={all} label="Copy all sheets" />}
                <CopyButton text={out} />
                <DownloadButton data={out} filename={`${cur.name}.${csv ? "csv" : "json"}`} />
              </>
            }
            bodyClassName="h-[460px] overflow-auto"
          >
            <CodeEditor value={out} readOnly lang={csv ? "text" : "json"} minHeight="460px" />
          </Pane>
        </>
      )}
    </div>
  );
}

export default function Excel({ preset }: ToolProps) {
  const mode = (preset?.mode as Mode) ?? "json-xlsx";
  if (mode === "json-xlsx") return <ToXlsx csv={false} />;
  if (mode === "csv-xlsx") return <ToXlsx csv />;
  return <FromXlsx csv={mode === "xlsx-csv"} />;
}
