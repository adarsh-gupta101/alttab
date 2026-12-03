"use client";

import { useState } from "react";
import clsx from "clsx";
import { FileDrop, formatBytes, Pane, Status } from "@/components/ui/kit";

/* [hex signature, offset, type, mime, extensions] */
const SIGS: [string, number, string, string, string][] = [
  ["89504e470d0a1a0a", 0, "PNG image", "image/png", "png"], ["ffd8ff", 0, "JPEG image", "image/jpeg", "jpg jpeg"], ["474946383961", 0, "GIF image (89a)", "image/gif", "gif"], ["474946383761", 0, "GIF image (87a)", "image/gif", "gif"],
  ["52494646????????57454250", 0, "WebP image", "image/webp", "webp"], ["????????6674797061766966", 0, "AVIF image", "image/avif", "avif"], ["????????6674797068656963", 0, "HEIC image", "image/heic", "heic"], ["424d", 0, "BMP image", "image/bmp", "bmp"],
  ["00000100", 0, "ICO icon", "image/x-icon", "ico"], ["49492a00", 0, "TIFF image (LE)", "image/tiff", "tif tiff"], ["4d4d002a", 0, "TIFF image (BE)", "image/tiff", "tif tiff"], ["38425053", 0, "Photoshop document", "image/vnd.adobe.photoshop", "psd"],
  ["25504446", 0, "PDF document", "application/pdf", "pdf"], ["504b0304", 0, "ZIP archive (or DOCX/XLSX/JAR/APK…)", "application/zip", "zip docx xlsx pptx jar apk epub odt"], ["504b0506", 0, "ZIP archive (empty)", "application/zip", "zip"],
  ["1f8b", 0, "GZIP compressed", "application/gzip", "gz tgz"], ["425a68", 0, "BZIP2 compressed", "application/x-bzip2", "bz2"], ["fd377a585a00", 0, "XZ compressed", "application/x-xz", "xz"], ["377abcaf271c", 0, "7-Zip archive", "application/x-7z-compressed", "7z"],
  ["526172211a0700", 0, "RAR archive (v4)", "application/vnd.rar", "rar"], ["526172211a070100", 0, "RAR archive (v5)", "application/vnd.rar", "rar"], ["28b52ffd", 0, "Zstandard compressed", "application/zstd", "zst"], ["7573746172", 257, "TAR archive", "application/x-tar", "tar"],
  ["7f454c46", 0, "ELF executable (Linux)", "application/x-executable", "(none) so o"], ["4d5a", 0, "Windows executable (PE/MZ)", "application/vnd.microsoft.portable-executable", "exe dll"], ["cafebabe", 0, "Java class file or Mach-O fat binary", "application/java-vm", "class"],
  ["cffaedfe", 0, "Mach-O 64-bit (macOS)", "application/x-mach-binary", "(none) dylib"], ["0061736d", 0, "WebAssembly module", "application/wasm", "wasm"], ["dex0a", 0, "Android DEX", "application/octet-stream", "dex"],
  ["53514c69746520666f726d6174203300", 0, "SQLite database", "application/vnd.sqlite3", "db sqlite sqlite3"], ["50415231", 0, "Parquet file", "application/vnd.apache.parquet", "parquet"], ["4f626a01", 0, "Avro container", "application/avro", "avro"],
  ["d0cf11e0a1b11ae1", 0, "MS Office legacy (DOC/XLS/PPT/MSI)", "application/x-ole-storage", "doc xls ppt msi"], ["7b5c727466", 0, "RTF document", "application/rtf", "rtf"],
  ["494433", 0, "MP3 audio (ID3)", "audio/mpeg", "mp3"], ["fffb", 0, "MP3 audio", "audio/mpeg", "mp3"], ["4f676753", 0, "OGG container", "audio/ogg", "ogg oga ogv opus"], ["664c6143", 0, "FLAC audio", "audio/flac", "flac"], ["52494646????????57415645", 0, "WAV audio", "audio/wav", "wav"],
  ["????????66747970", 0, "MP4 / MOV / M4A (ISO BMFF)", "video/mp4", "mp4 m4a mov"], ["1a45dfa3", 0, "Matroska / WebM", "video/webm", "mkv webm"], ["52494646????????41564920", 0, "AVI video", "video/x-msvideo", "avi"],
  ["774f4646", 0, "WOFF font", "font/woff", "woff"], ["774f4632", 0, "WOFF2 font", "font/woff2", "woff2"], ["0001000000", 0, "TrueType font", "font/ttf", "ttf"], ["4f54544f", 0, "OpenType font", "font/otf", "otf"],
  ["2d2d2d2d2d424547494e", 0, "PEM (certificate or key)", "application/x-pem-file", "pem crt key"], ["3082", 0, "DER (ASN.1, certificate or key)", "application/x-x509-ca-cert", "der cer"], ["efbbbf", 0, "UTF-8 text with BOM", "text/plain", "txt"],
  ["fffe", 0, "UTF-16 LE text (BOM)", "text/plain", "txt"], ["feff", 0, "UTF-16 BE text (BOM)", "text/plain", "txt"], ["213c617263683e", 0, "Unix ar archive / .deb", "application/x-archive", "a deb"], ["edabeedb", 0, "RPM package", "application/x-rpm", "rpm"],
];

function match(b: Uint8Array) {
  const hits: typeof SIGS = [];
  for (const s of SIGS) {
    const [sig, off] = s;
    const ok = sig.match(/../g)!.every((h, i) => h === "??" || b[off + i] === parseInt(h, 16));
    if (ok && b.length >= off + sig.length / 2) hits.push(s);
  }
  return hits.sort((a, b2) => b2[0].replace(/\?/g, "").length - a[0].replace(/\?/g, "").length);
}

function sniffText(b: Uint8Array) {
  const s = new TextDecoder("utf-8", { fatal: false }).decode(b.subarray(0, 4096)).trimStart();
  if (b.subarray(0, 4096).some((x) => x === 0)) return null;
  if (/^<\?xml[\s\S]*<svg|^<svg/i.test(s)) return ["SVG image", "image/svg+xml"];
  if (/^<!doctype html|^<html/i.test(s)) return ["HTML document", "text/html"];
  if (/^<\?xml/.test(s)) return ["XML document", "application/xml"];
  if (/^[{[]/.test(s)) return ["JSON (probably)", "application/json"];
  if (/^#!/.test(s)) return [`Script (${s.split("\n")[0]})`, "text/x-shellscript"];
  if (/^%PDF/.test(s)) return ["PDF document", "application/pdf"];
  return ["Plain text", "text/plain"];
}

export default function FileType() {
  const [res, setRes] = useState<{ name: string; size: number; hex: string; hits: typeof SIGS; text: string[] | null; claimed: string } | null>(null);
  async function check(files: File[]) {
    const f = files[0];
    const b = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
    setRes({ name: f.name, size: f.size, hex: Array.from(b.subarray(0, 32), (x) => x.toString(16).padStart(2, "0")).join(" "), hits: match(b), text: sniffText(b), claimed: f.type || "(none)" });
  }
  const ext = res?.name.includes(".") ? res.name.split(".").pop()!.toLowerCase() : "";
  const top = res?.hits[0];
  const mismatch = top && ext && !top[4].split(" ").includes(ext);
  return (
    <div className="space-y-4">
      <FileDrop onFiles={check}><p className="text-sm font-medium">Drop any file. Only the first 4 KB is read.</p></FileDrop>
      {res && (
        <>
          {top ? (
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <div className="text-[11px] tracking-wide text-faint uppercase">Real type (from magic bytes)</div>
              <div className="mt-1 text-2xl font-bold">{top[2]}</div>
              <div className="mt-1 font-mono text-sm text-muted">{top[3]} · usual extensions: {top[4]}</div>
            </div>
          ) : res.text ? (
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-card"><div className="text-[11px] text-faint uppercase">No binary signature: looks like text</div><div className="mt-1 text-2xl font-bold">{res.text[0]}</div><div className="font-mono text-sm text-muted">{res.text[1]}</div></div>
          ) : <Status kind="info">Unknown binary format.</Status>}
          {mismatch && <Status kind="error">The extension “.{ext}” doesn&apos;t match the content ({top![2]}). The file may be renamed, or disguised.</Status>}
          <Pane title={`${res.name} · ${formatBytes(res.size)}`}>
            <table className="w-full text-[13px]"><tbody>
              <tr className="border-b border-border"><td className="w-44 px-3.5 py-2 text-muted">Extension</td><td className="px-3.5 py-2 font-mono">{ext || "(none)"}</td></tr>
              <tr className="border-b border-border"><td className="px-3.5 py-2 text-muted">Browser-reported MIME</td><td className="px-3.5 py-2 font-mono">{res.claimed}</td></tr>
              <tr><td className="px-3.5 py-2 text-muted">First 32 bytes</td><td className="px-3.5 py-2 font-mono text-[12px] break-all">{res.hex}</td></tr>
            </tbody></table>
          </Pane>
          {res.hits.length > 1 && <Pane title="Other possible matches"><ul className="p-3 text-[13px]">{res.hits.slice(1).map((h) => <li key={h[2]} className={clsx("py-0.5")}>{h[2]} <span className="font-mono text-faint">{h[3]}</span></li>)}</ul></Pane>}
        </>
      )}
    </div>
  );
}
