/* Archive readers: ZIP (fflate), TAR (own parser), GZ (fflate), 7z/RAR/others (libarchive WASM). */

export interface Entry {
  path: string;
  size: number;
  dir: boolean;
  data?: Uint8Array;
  getData?: () => Promise<Uint8Array>;
  mtime?: Date;
}

const dec = new TextDecoder();
const str = (b: Uint8Array, s: number, n: number) => dec.decode(b.subarray(s, s + n)).replace(/\0.*$/s, "");

export function readTar(buf: Uint8Array): Entry[] {
  const out: Entry[] = [];
  let off = 0;
  let longName: string | null = null;
  let paxPath: string | null = null;
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((x) => x === 0)) break;
    const name = str(h, 0, 100);
    const size = parseInt(str(h, 124, 12).trim() || "0", 8);
    const mtime = parseInt(str(h, 136, 12).trim() || "0", 8);
    const type = String.fromCharCode(h[156] || 48);
    const magic = str(h, 257, 6);
    const prefix = magic.startsWith("ustar") ? str(h, 345, 155) : "";
    const data = buf.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === "L") { longName = dec.decode(data).replace(/\0.*$/s, ""); continue; }
    if (type === "x") { const m = dec.decode(data).match(/\d+ path=([^\n]*)\n/); paxPath = m?.[1] ?? null; continue; }
    if (type === "g") continue;
    const path = paxPath ?? longName ?? (prefix ? `${prefix}/${name}` : name);
    longName = paxPath = null;
    out.push({ path, size, dir: type === "5" || path.endsWith("/"), data: type === "5" ? undefined : data, mtime: mtime ? new Date(mtime * 1000) : undefined });
  }
  return out;
}

export async function readArchive(file: File, kind: string): Promise<{ entries: Entry[]; format: string }> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const f = await import("fflate");
  const isGz = buf[0] === 0x1f && buf[1] === 0x8b;
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  const isTar = buf.length > 262 && str(buf, 257, 5) === "ustar";
  if (isZip) {
    const files = f.unzipSync(buf);
    return { format: "ZIP", entries: Object.entries(files).map(([path, data]) => ({ path, size: data.length, dir: path.endsWith("/"), data })) };
  }
  if (isGz) {
    const raw = f.gunzipSync(buf);
    if (raw.length > 262 && str(raw, 257, 5) === "ustar") return { format: "TAR.GZ", entries: readTar(raw) };
    return { format: "GZIP", entries: [{ path: file.name.replace(/\.gz$|\.gzip$/i, "") || "decompressed", size: raw.length, dir: false, data: raw }] };
  }
  if (isTar) return { format: "TAR", entries: readTar(buf) };
  // 7z, RAR, xz, bz2, iso, cab… via libarchive
  const { Archive } = await import("libarchive.js");
  Archive.init({ workerUrl: "/vendor/libarchive/worker-bundle.js" });
  const archive = await Archive.open(file);
  const tree = await archive.getFilesArray();
  void kind;
  return {
    format: file.name.split(".").pop()?.toUpperCase() ?? "ARCHIVE",
    entries: tree.map((t: { file: { name: string; size: number; extract: () => Promise<File> }; path: string }) => ({
      path: `${t.path}${t.file.name}`,
      size: t.file.size,
      dir: false,
      getData: async () => new Uint8Array(await (await t.file.extract()).arrayBuffer()),
    })),
  };
}
