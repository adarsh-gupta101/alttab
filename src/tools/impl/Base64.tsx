"use client";

import { useCallback, useState } from "react";
import { Download, FileIcon } from "lucide-react";
import type { ToolProps } from "..";
import { base64ToBytes, base64ToUtf8, bytesToBase64, EXT, sniffMime, utf8ToBase64 } from "@/lib/bytes";
import { Button, CopyButton, downloadBlob, FileDrop, formatBytes, Pane, Segmented, Status, TextArea, Toggle } from "@/components/ui/kit";
import { Transform } from "@/components/ui/Transform";
import { ImageMode } from "@/components/tool/Base64Image";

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
