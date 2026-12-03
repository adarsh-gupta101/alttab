export function utf8ToBase64(s: string, urlSafe = false): string {
  return bytesToBase64(new TextEncoder().encode(s), urlSafe);
}

export function bytesToBase64(bytes: Uint8Array, urlSafe = false): string {
  let bin = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode(...bytes.subarray(i, i + CH));
  const b = btoa(bin);
  return urlSafe ? b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b;
}

export function base64ToBytes(b64: string): Uint8Array {
  let s = b64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error("Input contains characters that are not valid Base64.");
  s = s.replace(/=+$/, "");
  if (s.length % 4 === 1) throw new Error("Base64 length is invalid (one character too many or too few).");
  s += "===".slice((s.length + 3) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function base64ToUtf8(b64: string): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(base64ToBytes(b64));
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Sniff a MIME type from magic bytes (small, common set). */
export function sniffMime(b: Uint8Array): string | undefined {
  const h = (n: number) => bytesToHex(b.subarray(0, n));
  if (h(8) === "89504e470d0a1a0a") return "image/png";
  if (h(3) === "ffd8ff") return "image/jpeg";
  if (h(4) === "47494638") return "image/gif";
  if (h(4) === "52494646" && bytesToHex(b.subarray(8, 12)) === "57454250") return "image/webp";
  if (bytesToHex(b.subarray(4, 12)) === "6674797061766966") return "image/avif";
  if (h(4) === "25504446") return "application/pdf";
  if (h(4) === "504b0304") return "application/zip";
  if (h(2) === "1f8b") return "application/gzip";
  if (h(4) === "00000100") return "image/x-icon";
  if (h(2) === "424d") return "image/bmp";
  if (h(4) === "49492a00" || h(4) === "4d4d002a") return "image/tiff";
  if (bytesToHex(b.subarray(4, 8)) === "66747970" && /^(heic|heix|mif1)$/.test(new TextDecoder().decode(b.subarray(8, 12)))) return "image/heic";
  const head = new TextDecoder().decode(b.subarray(0, 256)).trimStart();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "image/svg+xml";
  return undefined;
}

export const EXT: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif", "image/svg+xml": "svg",
  "application/pdf": "pdf", "application/zip": "zip", "application/gzip": "gz", "image/x-icon": "ico",
  "image/bmp": "bmp", "image/tiff": "tiff", "image/heic": "heic",
};
