"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ClipboardPaste, Download, ExternalLink, ImageIcon, Maximize2, Minimize2, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { base64ToBytes, bytesToBase64, EXT, sniffMime } from "@/lib/bytes";
import { Button, CopyButton, downloadBlob, FileDrop, formatBytes, Pane, Segmented, Toolbar } from "@/components/ui/kit";

/* Image ⇄ Base64. Decoding always goes through real bytes and a blob: URL, so URL-safe Base64, line-wrapped
   data URIs and any format the browser can draw (PNG, JPEG, GIF, WebP, AVIF, SVG, BMP, ICO…) preview correctly. */

type Bg = "checker" | "light" | "dark";
const BG: Record<Bg, string> = {
  checker: "bg-surface-2 [background-image:repeating-conic-gradient(var(--surface-3)_0_25%,transparent_0_50%)] [background-size:18px_18px]",
  light: "bg-white",
  dark: "bg-[#0b0b10]",
};

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9294fd"/><stop offset="1" stop-color="#6a3fd6"/></linearGradient></defs><rect x="1" y="1" width="22" height="22" rx="6" fill="url(#g)"/><path d="M6 12h9M11.5 8.5 15 12l-3.5 3.5M18 7.5v9" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SAMPLE = `data:image/svg+xml;base64,${typeof btoa === "function" ? btoa(SAMPLE_SVG) : ""}`;

const label = (mime?: string) => (mime ? (EXT[mime] ?? mime.replace(/^image\//, "")).toUpperCase() : "Unknown");

function Chip({ children, tone }: { children: React.ReactNode; tone?: "accent" }) {
  return <span className={clsx("inline-flex h-6 items-center rounded-md px-2 text-[11.5px] font-medium tabular-nums", tone === "accent" ? "bg-accent-soft text-accent" : "bg-surface-3 text-muted")}>{children}</span>;
}

function PreviewBox({ src, bg, fit, onSize, onError, empty }: { src?: string; bg: Bg; fit: boolean; onSize: (w: number, h: number) => void; onError: () => void; empty: React.ReactNode }) {
  return (
    <div className={clsx("relative grid min-h-[260px] place-items-center overflow-auto rounded-lg p-4 sm:min-h-[380px]", BG[bg])}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt="Preview"
          onLoad={(e) => onSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
          onError={onError}
          className={clsx("animate-[alt-pop_.35s_ease-out] rounded-sm shadow-[0_8px_30px_-12px_rgba(0,0,0,.45)]", fit ? "max-h-[340px] max-w-full object-contain sm:max-h-[460px]" : "max-w-none")}
        />
      ) : (
        empty
      )}
    </div>
  );
}

function ViewControls({ bg, setBg, fit, setFit }: { bg: Bg; setBg: (b: Bg) => void; fit: boolean; setFit: (f: boolean) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <Segmented size="sm" value={bg} onChange={setBg} options={[["checker", "▦"], ["light", "Light"], ["dark", "Dark"]]} />
      <Button size="sm" variant="ghost" onClick={() => setFit(!fit)} title={fit ? "Show at actual size" : "Fit to box"}>
        {fit ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
      </Button>
    </div>
  );
}

export function ImageMode({ decodeFirst }: { decodeFirst: boolean }) {
  const [dir, setDir] = useState<"encode" | "decode">(decodeFirst ? "decode" : "encode");
  return (
    <div>
      <Toolbar>
        <Segmented value={dir} onChange={setDir} options={[["encode", "Image → Base64"], ["decode", "Base64 → Image"]]} />
      </Toolbar>
      {dir === "encode" ? <Encode /> : <Decode />}
    </div>
  );
}

/* ───────────── Base64 → Image ───────────── */
function Decode() {
  const [text, setText] = useState("");
  const [bg, setBg] = useState<Bg>("checker");
  const [fit, setFit] = useState(true);
  const [dims, setDims] = useState<[number, number] | null>(null);
  const [broken, setBroken] = useState(false);

  const decoded = useMemo(() => {
    const t = text.trim();
    if (!t) return null;
    try {
      const declared = t.match(/^data:([^;,]+)/)?.[1];
      const bytes = base64ToBytes(t);
      if (!bytes.length) throw new Error("There's no data after the prefix.");
      const sniffed = sniffMime(bytes);
      const mime = sniffed?.startsWith("image/") ? sniffed : declared?.startsWith("image/") ? declared : sniffed;
      return { bytes, mime, declared, err: "" };
    } catch (e) {
      return { bytes: null, mime: undefined, declared: undefined, err: (e as Error).message };
    }
  }, [text]);

  // blob: URLs instead of data: URIs: no size limit, and the bytes we show are exactly the bytes you download.
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    setDims(null);
    setBroken(false);
    if (!decoded?.bytes) return setUrl(undefined);
    const u = URL.createObjectURL(new Blob([decoded.bytes as BlobPart], decoded.mime ? { type: decoded.mime } : {}));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [decoded]);

  async function paste() {
    try {
      setText(await navigator.clipboard.readText());
    } catch {
      /* clipboard permission denied: the textarea still accepts Ctrl+V */
    }
  }
  const download = () => decoded?.bytes && downloadBlob(new Blob([decoded.bytes as BlobPart], { type: decoded.mime ?? "application/octet-stream" }), `image.${EXT[decoded.mime ?? ""] ?? "bin"}`);
  const dataUri = decoded?.bytes ? `data:${decoded.mime ?? "application/octet-stream"};base64,${bytesToBase64(decoded.bytes)}` : "";
  const notImage = decoded?.bytes && !decoded.mime?.startsWith("image/");

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Pane
        title="Base64 or data URI"
        actions={
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => setText(SAMPLE)}><Sparkles className="h-3.5 w-3.5" /> Sample</Button>
            <Button size="sm" variant="ghost" onClick={paste}><ClipboardPaste className="h-3.5 w-3.5" /> Paste</Button>
            {text && <Button size="sm" variant="ghost" onClick={() => setText("")} title="Clear"><Trash2 className="h-3.5 w-3.5" /></Button>}
          </div>
        }
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder={"Paste Base64 here, with or without the data:image/…;base64, prefix.\n\nURL-safe Base64 and line breaks are fine."}
          className="block h-[220px] w-full resize-y bg-transparent p-3.5 font-mono text-[12px] leading-relaxed break-all outline-none placeholder:text-faint sm:h-[420px]"
        />
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-3 py-2 text-[11.5px] text-muted">
          {!text.trim() ? (
            <span className="text-faint">Waiting for input</span>
          ) : decoded?.err ? (
            <span className="font-medium text-bad">{decoded.err}</span>
          ) : (
            <>
              <Chip>{text.trim().length.toLocaleString()} chars</Chip>
              <Chip>→ {formatBytes(decoded!.bytes!.length)}</Chip>
              {decoded?.declared && decoded.mime && decoded.declared !== decoded.mime && <span className="text-warn">Prefix says {label(decoded.declared)}, data is {label(decoded.mime)}</span>}
            </>
          )}
        </div>
      </Pane>

      <Pane title="Preview" actions={<ViewControls bg={bg} setBg={setBg} fit={fit} setFit={setFit} />} bodyClassName="p-2">
        <PreviewBox
          src={notImage || broken ? undefined : url}
          bg={bg}
          fit={fit}
          onSize={(w, h) => setDims([w, h])}
          onError={() => setBroken(true)}
          empty={
            decoded?.bytes ? (
              <div className="max-w-xs text-center">
                <TriangleAlert className="mx-auto mb-2 h-7 w-7 text-warn" />
                <p className="text-sm font-medium">{notImage ? `This decodes to ${label(decoded.mime)} data, not an image.` : `Your browser can't display ${label(decoded.mime)} images.`}</p>
                <p className="mt-1 text-xs text-muted">The bytes are valid. Download the file to open it elsewhere.</p>
              </div>
            ) : (
              <div className="text-center text-faint">
                <ImageIcon className="mx-auto mb-2 h-9 w-9 opacity-60" />
                <p className="text-sm">The image appears here</p>
                <button onClick={() => setText(SAMPLE)} className="mt-1 text-xs text-accent hover:underline">Try a sample</button>
              </div>
            )
          }
        />
        {decoded?.bytes && (
          <div className="flex flex-wrap items-center gap-1.5 px-1.5 pt-2.5 pb-1">
            <Chip tone="accent">{label(decoded.mime)}</Chip>
            {dims && <Chip>{dims[0]} × {dims[1]} px</Chip>}
            <Chip>{formatBytes(decoded.bytes.length)}</Chip>
            <div className="ml-auto flex flex-wrap gap-1.5">
              {url && <Button size="sm" variant="ghost" onClick={() => window.open(url, "_blank", "noopener")}><ExternalLink className="h-3.5 w-3.5" /> Open</Button>}
              <CopyButton text={dataUri} label="Copy data URI" />
              <Button size="sm" variant="primary" onClick={download}><Download className="h-3.5 w-3.5" /> Download .{EXT[decoded.mime ?? ""] ?? "bin"}</Button>
            </div>
          </div>
        )}
      </Pane>
    </div>
  );
}

/* ───────────── Image → Base64 ───────────── */
type Fmt = "uri" | "b64" | "html" | "css" | "md" | "json";
const FMTS: [Fmt, string][] = [["uri", "Data URI"], ["b64", "Base64"], ["html", "<img>"], ["css", "CSS"], ["md", "Markdown"], ["json", "JSON"]];

function Encode() {
  const [img, setImg] = useState<{ uri: string; name: string; size: number; mime: string } | null>(null);
  const [dims, setDims] = useState<[number, number] | null>(null);
  const [fmt, setFmt] = useState<Fmt>("uri");
  const [bg, setBg] = useState<Bg>("checker");
  const [fit, setFit] = useState(true);

  async function load(f: File) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const mime = sniffMime(bytes) ?? (f.type || "application/octet-stream");
    setDims(null);
    setImg({ uri: `data:${mime};base64,${bytesToBase64(bytes)}`, name: f.name || `pasted.${EXT[mime] ?? "png"}`, size: f.size, mime });
  }
  // Ctrl+V an image from the clipboard (screenshots, copied images)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith("image/"));
      if (f) {
        e.preventDefault();
        void load(f);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  const b64 = img?.uri.slice(img.uri.indexOf(",") + 1) ?? "";
  const out = !img
    ? ""
    : fmt === "uri" ? img.uri
    : fmt === "b64" ? b64
    : fmt === "html" ? `<img src="${img.uri}" alt=""${dims ? ` width="${dims[0]}" height="${dims[1]}"` : ""} />`
    : fmt === "css" ? `.image {\n  background-image: url("${img.uri}");${dims ? `\n  width: ${dims[0]}px;\n  height: ${dims[1]}px;` : ""}\n}`
    : fmt === "md" ? `![${img.name}](${img.uri})`
    : JSON.stringify({ name: img.name, mime: img.mime, width: dims?.[0], height: dims?.[1], base64: b64 }, null, 2);
  const VIEW = 60000;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        <FileDrop onFiles={(f) => load(f[0])} accept="image/*" className={img ? "!p-4" : "!py-12"}>
          <p className="text-sm font-medium">{img ? "Drop another image" : "Drop an image, click to choose, or press Ctrl+V"}</p>
          {!img && <p className="text-xs text-muted">PNG, JPEG, GIF, WebP, AVIF, SVG, ICO… Nothing is uploaded.</p>}
        </FileDrop>
        {img && (
          <Pane title={<span className="truncate normal-case">{img.name}</span>} actions={<ViewControls bg={bg} setBg={setBg} fit={fit} setFit={setFit} />} bodyClassName="p-2">
            <PreviewBox src={img.uri} bg={bg} fit={fit} onSize={(w, h) => setDims([w, h])} onError={() => {}} empty={null} />
            <div className="flex flex-wrap items-center gap-1.5 px-1.5 pt-2.5 pb-1">
              <Chip tone="accent">{label(img.mime)}</Chip>
              {dims && <Chip>{dims[0]} × {dims[1]} px</Chip>}
              <Chip>{formatBytes(img.size)} → {formatBytes(img.uri.length)}</Chip>
              <Chip>+{Math.round((img.uri.length / Math.max(img.size, 1) - 1) * 100)}%</Chip>
            </div>
          </Pane>
        )}
      </div>

      <Pane
        title="Output"
        actions={img && <div className="flex gap-1.5"><CopyButton text={out} /><Button size="sm" variant="ghost" onClick={() => downloadBlob(out, `${img.name.replace(/\.[^.]+$/, "")}.${fmt === "json" ? "json" : fmt === "css" ? "css" : fmt === "html" ? "html" : "txt"}`)}><Download className="h-3.5 w-3.5" /></Button></div>}
      >
        <div className="border-b border-border px-3 py-2">
          <Segmented size="sm" value={fmt} onChange={setFmt} options={FMTS} />
        </div>
        {img ? (
          <>
            <pre className="h-[260px] overflow-auto p-3.5 font-mono text-[12px] leading-relaxed break-all whitespace-pre-wrap text-fg/85 sm:h-[400px]">
              {out.length > VIEW ? out.slice(0, VIEW) : out}
              {out.length > VIEW && <span className="text-faint">{`\n… ${formatBytes(out.length - VIEW)} more. Copy or Download gets all of it.`}</span>}
            </pre>
            {img.size > 10240 && (
              <p className="flex items-start gap-1.5 border-t border-border px-3 py-2 text-[11.5px] text-muted">
                <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0 text-warn" /> Inline Base64 is a third larger than the file and can&apos;t be cached separately. It suits icons and small images, roughly under 10 KB.
              </p>
            )}
          </>
        ) : (
          <div className="grid h-[260px] place-items-center p-6 text-center text-sm text-faint sm:h-[400px]">The Base64 output appears here.</div>
        )}
      </Pane>
    </div>
  );
}
