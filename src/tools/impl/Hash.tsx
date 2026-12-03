"use client";

import { useEffect, useState } from "react";
import { md5, sha1, sha224, sha256, sha384, sha512, sha3, blake2b, blake2s, blake3, crc32, xxhash64, createMD5, createSHA256, createSHA1, createSHA512 } from "hash-wasm";
import type { ToolProps } from "..";
import { bytesToBase64 } from "@/lib/bytes";
import { usePref } from "@/lib/storage";
import { CopyButton, FileDrop, formatBytes, Pane, Segmented, TextArea, TextInput, Toggle, Toolbar } from "@/components/ui/kit";

type Algo = { id: string; label: string; fn: (d: string | Uint8Array) => Promise<string> };

const ALGOS: Algo[] = [
  { id: "md5", label: "MD5", fn: (d) => md5(d) },
  { id: "sha1", label: "SHA-1", fn: (d) => sha1(d) },
  { id: "sha224", label: "SHA-224", fn: (d) => sha224(d) },
  { id: "sha256", label: "SHA-256", fn: (d) => sha256(d) },
  { id: "sha384", label: "SHA-384", fn: (d) => sha384(d) },
  { id: "sha512", label: "SHA-512", fn: (d) => sha512(d) },
  { id: "sha3-256", label: "SHA3-256", fn: (d) => sha3(d, 256) },
  { id: "sha3-512", label: "SHA3-512", fn: (d) => sha3(d, 512) },
  { id: "blake2b", label: "BLAKE2b-512", fn: (d) => blake2b(d) },
  { id: "blake2s", label: "BLAKE2s-256", fn: (d) => blake2s(d) },
  { id: "blake3", label: "BLAKE3", fn: (d) => blake3(d) },
  { id: "crc32", label: "CRC32", fn: (d) => crc32(d) },
  { id: "xxhash64", label: "xxHash64", fn: (d) => xxhash64(d) },
];

const FAMILY: Record<string, string[]> = {
  "sha3-256": ["sha3-256", "sha3-512"],
  blake2b: ["blake2b", "blake2s"],
};

function hexToB64(hex: string) {
  const b = new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));
  return bytesToBase64(b);
}

export default function Hash({ preset }: ToolProps) {
  const focus = (preset?.algo as string) ?? "all";
  const [mode, setMode] = useState<"text" | "file">(preset?.file ? "file" : "text");
  const [text, setText] = usePref("input:hash", "hello world");
  const [file, setFile] = useState<File | null>(null);
  const [upper, setUpper] = useState(false);
  const [b64, setB64] = useState(false);
  const [compare, setCompare] = useState("");
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<number | null>(null);

  const shown = focus === "all" ? ALGOS : ALGOS.filter((a) => (FAMILY[focus] ?? [focus]).includes(a.id) || (preset?.file && ["md5", "sha1", "sha256", "sha512"].includes(a.id)));
  const others = focus === "all" ? [] : ALGOS.filter((a) => !shown.includes(a));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out: Record<string, string> = {};
      if (mode === "text") {
        for (const a of ALGOS) out[a.id] = await a.fn(text);
      } else if (file) {
        // Stream big files through incremental hashers so memory stays flat.
        const hashers = { md5: await createMD5(), sha1: await createSHA1(), sha256: await createSHA256(), sha512: await createSHA512() };
        Object.values(hashers).forEach((h) => h.init());
        const reader = file.stream().getReader();
        let done = 0;
        while (true) {
          const { value, done: end } = await reader.read();
          if (end || cancelled) break;
          Object.values(hashers).forEach((h) => h.update(value));
          done += value.length;
          setProgress(done / file.size);
        }
        for (const [k, h] of Object.entries(hashers)) out[k] = h.digest();
        if (file.size < 64 * 1024 * 1024) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          for (const a of ALGOS) if (!out[a.id]) out[a.id] = await a.fn(bytes);
        }
        setProgress(null);
      }
      if (!cancelled) setHashes(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [text, file, mode]);

  const fmt = (h?: string) => (!h ? "" : b64 ? hexToB64(h) : upper ? h.toUpperCase() : h);
  const cmp = compare.trim().toLowerCase();

  return (
    <div>
      <Toolbar>
        <Segmented value={mode} onChange={setMode} options={[["text", "Text"], ["file", "File"]]} />
        <Toggle checked={upper} onChange={setUpper} label="Uppercase" />
        <Toggle checked={b64} onChange={setB64} label="Base64 output" />
      </Toolbar>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div>
          {mode === "text" ? (
            <Pane title="Text (UTF-8)">
              <TextArea value={text} onChange={(e) => setText(e.target.value)} rows={10} placeholder="Type or paste text to hash…" />
            </Pane>
          ) : (
            <>
              <FileDrop onFiles={(f) => setFile(f[0])}>
                <p className="text-sm font-medium">{file ? file.name : "Drop a file to checksum"}</p>
                <p className="text-xs text-muted">{file ? formatBytes(file.size) : "Any size, streamed locally. Nothing is uploaded."}</p>
              </FileDrop>
              {progress !== null && (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full bg-accent transition-all" style={{ width: `${progress * 100}%` }} />
                </div>
              )}
            </>
          )}
          <div className="mt-4">
            <span className="mb-1.5 block text-[12px] font-medium text-muted">Compare with an expected hash</span>
            <TextInput value={compare} onChange={(e) => setCompare(e.target.value)} placeholder="Paste a checksum to verify" className="w-full font-mono" />
          </div>
        </div>
        <div className="space-y-2.5">
          {[...shown, ...others].map((a, i) => {
            const h = fmt(hashes[a.id]);
            const match = cmp && hashes[a.id] && (cmp === hashes[a.id].toLowerCase() || compare.trim() === hexToB64(hashes[a.id]));
            return (
              <div key={a.id}>
                {i === shown.length && others.length > 0 && <p className="mt-5 mb-2 text-[11px] font-medium tracking-wide text-faint uppercase">Other algorithms</p>}
                <div className={`rounded-xl border bg-surface px-3.5 py-2.5 shadow-card ${match ? "border-ok ring-2 ring-ok/30" : "border-border"}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-muted">
                      {a.label} {match && <span className="ml-1 text-ok">✓ matches</span>}
                    </span>
                    <CopyButton text={h} />
                  </div>
                  <code className={`block font-mono text-[12.5px] break-all ${i < shown.length && focus !== "all" ? "text-fg" : "text-fg/85"}`}>{h || (mode === "file" && !file ? "-" : "…")}</code>
                </div>
              </div>
            );
          })}
          {mode === "file" && file && file.size >= 64 * 1024 * 1024 && <p className="text-xs text-faint">Files over 64 MB show MD5, SHA-1, SHA-256 and SHA-512 (streamed).</p>}
        </div>
      </div>
    </div>
  );
}
