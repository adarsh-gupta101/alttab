"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Download, Trash2 } from "lucide-react";
import type { ToolProps } from "..";
import { makeZip } from "@/lib/zip";
import { usePref } from "@/lib/storage";
import { Button, CodeEditor, CopyButton, downloadBlob, DownloadButton, FileDrop, formatBytes, NumberInput, Pane, Select, Status, TextArea, TextInput, Toggle } from "@/components/ui/kit";

async function pdfjs() {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
  return lib;
}

function ToText() {
  const [name, setName] = useState("");
  const [pages, setPages] = useState<string[]>([]);
  const [progress, setProgress] = useState("");
  const [err, setErr] = useState("");
  const [layout, setLayout] = useState(true);
  async function load(f: File[]) {
    setErr("");
    setPages([]);
    setName(f[0].name);
    try {
      const lib = await pdfjs();
      const doc = await lib.getDocument({ data: new Uint8Array(await f[0].arrayBuffer()) }).promise;
      const out: string[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        setProgress(`Page ${i} / ${doc.numPages}`);
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        let text = "";
        let lastY: number | null = null;
        for (const it of tc.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
          const y = it.transform[5];
          if (layout && lastY !== null && Math.abs(y - lastY) > 2) text += "\n";
          else if (lastY !== null && !text.endsWith(" ") && !it.str.startsWith(" ")) text += layout ? " " : "";
          text += it.str;
          if (!layout && it.hasEOL) text += "\n";
          lastY = y;
        }
        out.push(text.replace(/[ \t]+\n/g, "\n").trim());
      }
      setPages(out);
      setProgress("");
      if (out.every((p) => !p)) setErr("No text found. This PDF is probably scanned images; it needs OCR.");
    } catch (e) {
      setErr(`Couldn't read the PDF: ${(e as Error).message}`);
      setProgress("");
    }
  }
  const all = pages.map((p, i) => `--- Page ${i + 1} ---\n${p}`).join("\n\n");
  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept="application/pdf,.pdf"><p className="text-sm font-medium">{name || "Drop a PDF"}</p><p className="text-xs text-muted">Text is extracted with PDF.js in your browser.</p></FileDrop>
      <Toggle checked={layout} onChange={setLayout} label="Keep line breaks by position" />
      {progress && <Status kind="info">{progress}</Status>}
      {err && <Status kind="error">{err}</Status>}
      {pages.length > 0 && (
        <Pane title={`${pages.length} pages · ${all.split(/\s+/).length.toLocaleString()} words`} actions={<><CopyButton text={all} /><DownloadButton data={all} filename={name.replace(/\.pdf$/i, ".txt")} /></>} bodyClassName="h-[560px] overflow-auto">
          <CodeEditor value={all} readOnly minHeight="560px" wrap lineNumbers={false} />
        </Pane>
      )}
    </div>
  );
}

function MakePdf() {
  const [text, setText] = usePref("pdf:text", "Release notes\n\n- Added dark mode\n- Faster startup (2.3 s → 0.9 s)\n- Fixed crash when the cart is empty\n\n2026-12-02 09:31:07 INFO  App started on port 8080");
  const [font, setFont] = useState<"Courier" | "Helvetica" | "TimesRoman">("Courier");
  const [size, setSize] = useState(10);
  const [pageSize, setPageSize] = useState<"A4" | "Letter">("A4");
  const [title, setTitle] = useState("document");
  const [numbers, setNumbers] = useState(true);
  const [note, setNote] = useState("");
  async function make() {
    const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
    const doc = await PDFDocument.create();
    const f = await doc.embedFont(StandardFonts[font]);
    const [W, H] = pageSize === "A4" ? [595.28, 841.89] : [612, 792];
    const margin = 50;
    const lh = size * 1.35;
    const maxW = W - margin * 2;
    let replaced = 0;
    const clean = text.replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, () => { replaced++; return "?"; });
    const lines: string[] = [];
    for (const raw of clean.replace(/\t/g, "    ").split("\n")) {
      let cur = "";
      for (const word of raw.split(/(\s+)/)) {
        if (f.widthOfTextAtSize(cur + word, size) > maxW && cur) { lines.push(cur); cur = word.trimStart(); }
        else cur += word;
        while (f.widthOfTextAtSize(cur, size) > maxW) { let i = cur.length; while (i > 1 && f.widthOfTextAtSize(cur.slice(0, i), size) > maxW) i--; lines.push(cur.slice(0, i)); cur = cur.slice(i); }
      }
      lines.push(cur);
    }
    const perPage = Math.floor((H - margin * 2) / lh);
    const total = Math.ceil(lines.length / perPage) || 1;
    for (let p = 0; p < total; p++) {
      const page = doc.addPage([W, H]);
      lines.slice(p * perPage, (p + 1) * perPage).forEach((l, i) => page.drawText(l, { x: margin, y: H - margin - (i + 1) * lh + lh * 0.25, size, font: f, color: rgb(0.1, 0.1, 0.12) }));
      if (numbers) page.drawText(`${p + 1} / ${total}`, { x: W / 2 - 15, y: 25, size: 8, font: f, color: rgb(0.5, 0.5, 0.5) });
    }
    doc.setTitle(title);
    doc.setProducer("alttab");
    downloadBlob(new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }), `${title || "document"}.pdf`);
    setNote(replaced ? `${replaced} character(s) outside Latin-1 were replaced with “?”: the built-in PDF fonts can't draw them.` : `Created ${total} page${total > 1 ? "s" : ""}.`);
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={font} onChange={setFont} options={[["Courier", "Courier (monospace, logs)"], ["Helvetica", "Helvetica"], ["TimesRoman", "Times"]]} />
        <NumberInput label="Size" value={size} onChange={setSize} min={6} max={24} />
        <Select value={pageSize} onChange={setPageSize} options={[["A4", "A4"], ["Letter", "US Letter"]]} />
        <TextInput value={title} onChange={(e) => setTitle(e.target.value)} className="w-40" placeholder="File name" />
        <Toggle checked={numbers} onChange={setNumbers} label="Page numbers" />
        <Button variant="primary" onClick={make}><Download className="h-4 w-4" /> Create PDF</Button>
      </div>
      {note && <Status kind="info">{note}</Status>}
      <Pane title="Text"><TextArea value={text} onChange={(e) => setText(e.target.value)} rows={18} /></Pane>
    </div>
  );
}

function Merge() {
  const [files, setFiles] = useState<{ file: File; pages: number }[]>([]);
  const [busy, setBusy] = useState(false);
  async function add(list: File[]) {
    const { PDFDocument } = await import("pdf-lib");
    const loaded = await Promise.all(list.map(async (file) => ({ file, pages: (await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true })).getPageCount() })));
    setFiles((c) => [...c, ...loaded]);
  }
  const move = (i: number, d: number) => { const n = [...files]; [n[i], n[i + d]] = [n[i + d], n[i]]; setFiles(n); };
  async function merge() {
    setBusy(true);
    const { PDFDocument } = await import("pdf-lib");
    const out = await PDFDocument.create();
    for (const { file } of files) {
      const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
      (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
    }
    downloadBlob(new Blob([(await out.save()) as BlobPart], { type: "application/pdf" }), "merged.pdf");
    setBusy(false);
  }
  return (
    <div className="space-y-4">
      <FileDrop onFiles={add} accept="application/pdf,.pdf" multiple><p className="text-sm font-medium">Drop PDFs to merge (in the order you want them)</p></FileDrop>
      {files.length > 0 && (
        <>
          <Pane title={`${files.length} files · ${files.reduce((n, f) => n + f.pages, 0)} pages`}>
            <ul>{files.map((f, i) => <li key={i} className="flex items-center gap-2 border-b border-border px-3.5 py-2 text-[13px]"><span className="w-6 text-faint">{i + 1}.</span><span className="flex-1 truncate">{f.file.name}</span><span className="text-faint">{f.pages} pages · {formatBytes(f.file.size)}</span><Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></Button><Button size="sm" variant="ghost" disabled={i === files.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></Button><Button size="sm" variant="ghost" onClick={() => setFiles(files.filter((_, j) => j !== i))}><Trash2 className="h-3.5 w-3.5" /></Button></li>)}</ul>
          </Pane>
          <Button variant="primary" onClick={merge} disabled={busy || files.length < 2}><Download className="h-4 w-4" /> {busy ? "Merging…" : "Merge & download"}</Button>
        </>
      )}
    </div>
  );
}

function parseRanges(s: string, max: number): number[][] {
  return s.split(",").map((part) => part.trim()).filter(Boolean).map((part) => {
    const m = part.match(/^(\d+)(?:\s*-\s*(\d+|end))?$/i);
    if (!m) throw new Error(`“${part}” isn't a page or range (e.g. 1-3, 5, 8-end).`);
    const a = +m[1];
    const b = m[2] ? (m[2].toLowerCase() === "end" ? max : +m[2]) : a;
    if (a < 1 || b > max || a > b) throw new Error(`Range ${part} is outside 1–${max}.`);
    return Array.from({ length: b - a + 1 }, (_, i) => a + i - 1);
  });
}

function Split() {
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(0);
  const [mode, setMode] = useState<"each" | "ranges" | "extract">("ranges");
  const [ranges, setRanges] = useState("1-2, 3-end");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function load(f: File[]) {
    const { PDFDocument } = await import("pdf-lib");
    setFile(f[0]);
    setCount((await PDFDocument.load(await f[0].arrayBuffer(), { ignoreEncryption: true })).getPageCount());
  }
  async function split() {
    if (!file) return;
    setErr("");
    setBusy(true);
    try {
      const { PDFDocument } = await import("pdf-lib");
      const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
      const groups = mode === "each" ? src.getPageIndices().map((i) => [i]) : mode === "extract" ? [parseRanges(ranges, count).flat()] : parseRanges(ranges, count);
      const base = file.name.replace(/\.pdf$/i, "");
      const outs = await Promise.all(groups.map(async (g, i) => {
        const d = await PDFDocument.create();
        (await d.copyPages(src, g)).forEach((p) => d.addPage(p));
        return { name: mode === "extract" ? `${base}-extract.pdf` : `${base}-part${i + 1}-p${g[0] + 1}${g.length > 1 ? `-${g[g.length - 1] + 1}` : ""}.pdf`, data: await d.save() };
      }));
      if (outs.length === 1) downloadBlob(new Blob([outs[0].data as BlobPart], { type: "application/pdf" }), outs[0].name);
      else downloadBlob(await makeZip(outs), `${base}-split.zip`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept="application/pdf,.pdf"><p className="text-sm font-medium">{file ? `${file.name} · ${count} pages` : "Drop a PDF to split"}</p></FileDrop>
      {file && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
          <Select value={mode} onChange={setMode} options={[["ranges", "Split into ranges"], ["each", "One file per page"], ["extract", "Extract pages into one file"]]} />
          {mode !== "each" && <TextInput value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="1-3, 5, 8-end" className="w-56 font-mono" />}
          <Button variant="primary" onClick={split} disabled={busy}><Download className="h-4 w-4" /> {busy ? "Working…" : "Split"}</Button>
        </div>
      )}
      {err && <Status kind="error">{err}</Status>}
    </div>
  );
}

export default function Pdf({ preset }: ToolProps) {
  const m = preset?.mode as string;
  return m === "make" ? <MakePdf /> : m === "merge" ? <Merge /> : m === "split" ? <Split /> : <ToText />;
}
