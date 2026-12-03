"use client";

import { useCallback, useState } from "react";
import { Download, FileIcon } from "lucide-react";
import type { ToolProps } from "..";
import { base64ToBytes, base64ToUtf8, bytesToBase64, EXT, sniffMime, utf8ToBase64 } from "@/lib/bytes";
import { Button, CodeEditor, CopyButton, downloadBlob, FileDrop, formatBytes, Pane, Segmented, Status, TextArea, Toggle, Toolbar } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";

type Mode = "text" | "file" | "image";

export default function Base64({ preset }: ToolProps) {
  const [mode, setMode] = useState<Mode>((preset?.mode as Mode) ?? "text");
  return (
    <div>
      <div className="mb-4">
        <Segmented value={mode} onChange={setMode} options={[["text", "Text"], ["file", "File"], ["image", "Image"]]} />
      </div>
      {mode === "text" && <TextMode urlSafeDefault={!!preset?.urlSafe} />}
      {mode === "file" && <FileMode />}
      {mode === "image" && <ImageMode decodeFirst={!!preset?.decode} />}
    </div>
  );
}

function TextMode({ urlSafeDefault }: { urlSafeDefault: boolean }) {
  const [dir, setDir] = useState<"encode" | "decode">("encode");
  const [urlSafe, setUrlSafe] = useState(urlSafeDefault);
  const [perLine, setPerLine] = useState(false);
  const run = useCallback(
    (input: string) => {
      const f = (s: string) => (dir === "encode" ? utf8ToBase64(s, urlSafe) : base64ToUtf8(s));
      const output = perLine ? input.split("\n").map((l) => (l ? f(l) : "")).join("\n") : f(input);
      return { output };
    },
    [dir, urlSafe, perLine],
  );
  return (
    <Transform
      key={dir}
      id={`base64:${dir}`}
      sample={dir === "encode" ? "Hello, world! 👋 Ünïcödé works too." : "SGVsbG8sIHdvcmxkISDwn5GLIMOcbsOvY8O2ZMOpIHdvcmtzIHRvby4="}
      run={run}
      wrap
      inputTitle={dir === "encode" ? "Text" : "Base64"}
      outputTitle={dir === "encode" ? "Base64" : "Text"}
      options={
        <>
          <Segmented value={dir} onChange={setDir} options={[["encode", "Encode"], ["decode", "Decode"]]} />
          {dir === "encode" && <Toggle checked={urlSafe} onChange={setUrlSafe} label="URL-safe (Base64URL)" />}
          <Toggle checked={perLine} onChange={setPerLine} label="Each line separately" />
        </>
      }
    />
  );
}

function FileMode() {
  const [file, setFile] = useState<{ name: string; size: number; b64: string } | null>(null);
  const [decodeIn, setDecodeIn] = useState("");
  const [err, setErr] = useState("");
  const [dataUri, setDataUri] = useState(false);

  async function onFiles(files: File[]) {
    const f = files[0];
    const bytes = new Uint8Array(await f.arrayBuffer());
    setFile({ name: f.name, size: f.size, b64: bytesToBase64(bytes) + "\u0000" + (f.type || "application/octet-stream") });
  }
  const [b64, type] = file ? file.b64.split("\u0000") : ["", ""];
  const out = file ? (dataUri ? `data:${type};base64,${b64}` : b64) : "";

  function decodeToFile() {
    setErr("");
    try {
      const bytes = base64ToBytes(decodeIn);
      const mime = decodeIn.match(/^data:([^;,]+)/)?.[1] ?? sniffMime(bytes) ?? "application/octet-stream";
      downloadBlob(new Blob([bytes as BlobPart], { type: mime }), `decoded.${EXT[mime] ?? "bin"}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div>
        <h3 className="mb-2 text-sm font-semibold">File → Base64</h3>
        <FileDrop onFiles={onFiles} />
        {file && (
          <Pane
            className="mt-4"
            title={
              <span className="flex items-center gap-1.5 normal-case">
                <FileIcon className="h-3.5 w-3.5" /> {file.name} · {formatBytes(file.size)}
              </span>
            }
            actions={<CopyButton text={out} />}
          >
            <div className="border-b border-border px-3 py-2">
              <Toggle checked={dataUri} onChange={setDataUri} label="Data URI prefix" />
            </div>
            <TextArea readOnly value={out.length > 200000 ? out.slice(0, 200000) + "\n… (truncated in view; Copy gets everything)" : out} rows={10} className="break-all" />
          </Pane>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Base64 → File</h3>
        <Pane title="Base64 or data URI" actions={<Button size="sm" variant="primary" onClick={decodeToFile} disabled={!decodeIn.trim()}><Download className="h-3.5 w-3.5" /> Download file</Button>}>
          <TextArea value={decodeIn} onChange={(e) => setDecodeIn(e.target.value)} rows={14} placeholder="Paste Base64 here. The file type is detected automatically." />
        </Pane>
        {err && <Status kind="error">{err}</Status>}
      </div>
    </div>
  );
}

function ImageMode({ decodeFirst }: { decodeFirst: boolean }) {
  const [dir, setDir] = useState<"encode" | "decode">(decodeFirst ? "decode" : "encode");
  const [img, setImg] = useState<{ uri: string; name: string; size: number } | null>(null);
  const [pasted, setPasted] = useState("");

  async function onFiles(files: File[]) {
    const f = files[0];
    const bytes = new Uint8Array(await f.arrayBuffer());
    const mime = f.type || sniffMime(bytes) || "image/png";
    setImg({ uri: `data:${mime};base64,${bytesToBase64(bytes)}`, name: f.name, size: f.size });
  }

  let preview = "";
  let err = "";
  if (dir === "decode" && pasted.trim()) {
    try {
      if (pasted.trim().startsWith("data:")) preview = pasted.trim();
      else {
        const bytes = base64ToBytes(pasted);
        const mime = sniffMime(bytes);
        if (!mime?.startsWith("image/")) throw new Error("That doesn't look like an image (no PNG/JPEG/GIF/WebP/SVG signature).");
        preview = `data:${mime};base64,${pasted.replace(/\s+/g, "")}`;
      }
    } catch (e) {
      err = (e as Error).message;
    }
  }

  const css = img ? `background-image: url("${img.uri}");` : "";
  const tag = img ? `<img src="${img.uri}" alt="" />` : "";

  return (
    <div>
      <Toolbar>
        <Segmented value={dir} onChange={setDir} options={[["encode", "Image → Base64"], ["decode", "Base64 → Image"]]} />
      </Toolbar>
      {dir === "encode" ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div>
            <FileDrop onFiles={onFiles} accept="image/*" />
            {img && (
              <div className="mt-4 grid place-items-center rounded-xl border border-border bg-surface-2 p-4 [background-image:repeating-conic-gradient(var(--surface-3)_0_25%,transparent_0_50%)] [background-size:16px_16px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.uri} alt={img.name} className="max-h-64 max-w-full" />
              </div>
            )}
          </div>
          {img && (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                {img.name} · {formatBytes(img.size)} → {formatBytes(img.uri.length)} as Base64 (+{Math.round((img.uri.length / img.size - 1) * 100)}%)
              </p>
              {[
                ["Data URI", img.uri],
                ["Base64 only", img.uri.split(",")[1]],
                ["HTML <img>", tag],
                ["CSS background", css],
              ].map(([label, v]) => (
                <Pane key={label} title={label} actions={<CopyButton text={v} />}>
                  <div className="max-h-20 overflow-hidden px-3.5 py-2.5 font-mono text-[12px] break-all text-muted">{v.slice(0, 400)}{v.length > 400 && "…"}</div>
                </Pane>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Pane title="Base64 or data URI" bodyClassName="h-[420px] overflow-auto">
            <CodeEditor value={pasted} onChange={setPasted} wrap minHeight="420px" placeholder="Paste Base64 image data…" lineNumbers={false} />
          </Pane>
          <Pane
            title="Preview"
            actions={preview && <Button size="sm" variant="ghost" onClick={() => { const bytes = base64ToBytes(preview); const mime = preview.match(/^data:([^;,]+)/)?.[1] ?? "image/png"; downloadBlob(new Blob([bytes as BlobPart], { type: mime }), `image.${EXT[mime] ?? "png"}`); }}><Download className="h-3.5 w-3.5" /> Download</Button>}
            bodyClassName="grid h-[420px] place-items-center p-4"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {preview ? <img src={preview} alt="Decoded" className="max-h-full max-w-full" /> : <span className="text-sm text-faint">The image appears here</span>}
          </Pane>
          {err && <div className="lg:col-span-2"><Status kind="error">{err}</Status></div>}
        </div>
      )}
    </div>
  );
}
