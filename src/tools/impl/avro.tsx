"use client";

import { useState } from "react";
import { DataTable } from "@/components/ui/DataTable";
import { CodeEditor, CopyButton, FileDrop, formatBytes, Pane, Status } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */

/* Avro Object Container File decoder (null + deflate codecs). */
class R {
  p = 0;
  constructor(public b: Uint8Array) {}
  long(): number {
    let n = 0n, shift = 0n, byte: number;
    do { byte = this.b[this.p++]; n |= BigInt(byte & 0x7f) << shift; shift += 7n; } while (byte & 0x80);
    const v = (n >> 1n) ^ -(n & 1n);
    return Number(v);
  }
  bytes(): Uint8Array { const n = this.long(); const out = this.b.subarray(this.p, this.p + n); this.p += n; return out; }
  str(): string { return new TextDecoder().decode(this.bytes()); }
  fixed(n: number) { const out = this.b.subarray(this.p, this.p + n); this.p += n; return out; }
  float() { const v = new DataView(this.b.buffer, this.b.byteOffset + this.p, 4).getFloat32(0, true); this.p += 4; return v; }
  double() { const v = new DataView(this.b.buffer, this.b.byteOffset + this.p, 8).getFloat64(0, true); this.p += 8; return v; }
}

function read(r: R, s: any, named: Record<string, any>): any {
  if (typeof s === "string") {
    switch (s) {
      case "null": return null;
      case "boolean": return r.b[r.p++] === 1;
      case "int": case "long": return r.long();
      case "float": return r.float();
      case "double": return r.double();
      case "bytes": return `0x${Array.from(r.bytes(), (x) => x.toString(16).padStart(2, "0")).join("")}`;
      case "string": return r.str();
      default: return read(r, named[s] ?? named[s.split(".").pop()!], named);
    }
  }
  if (Array.isArray(s)) return read(r, s[r.long()], named);
  if (s.logicalType === "timestamp-millis" && s.type === "long") return new Date(r.long()).toISOString();
  if (s.logicalType === "date" && s.type === "int") return new Date(r.long() * 86400000).toISOString().slice(0, 10);
  switch (s.type) {
    case "record": case "error": {
      if (s.name) named[s.name] = s;
      const o: Record<string, any> = {};
      for (const f of s.fields) o[f.name] = read(r, f.type, named);
      return o;
    }
    case "enum": if (s.name) named[s.name] = s; return s.symbols[r.long()];
    case "array": { const out: any[] = []; for (let n = r.long(); n !== 0; n = r.long()) { if (n < 0) { n = -n; r.long(); } for (let i = 0; i < n; i++) out.push(read(r, s.items, named)); } return out; }
    case "map": { const out: Record<string, any> = {}; for (let n = r.long(); n !== 0; n = r.long()) { if (n < 0) { n = -n; r.long(); } for (let i = 0; i < n; i++) out[r.str()] = read(r, s.values, named); } return out; }
    case "fixed": if (s.name) named[s.name] = s; return `0x${Array.from(r.fixed(s.size), (x) => x.toString(16).padStart(2, "0")).join("")}`;
    default: return read(r, s.type, named);
  }
}

async function decode(buf: Uint8Array, max: number) {
  if (!(buf[0] === 0x4f && buf[1] === 0x62 && buf[2] === 0x6a && buf[3] === 1)) throw new Error("Not an Avro object container file (missing Obj\\x01 header).");
  const r = new R(buf);
  r.p = 4;
  const meta: Record<string, string> = {};
  for (let n = r.long(); n !== 0; n = r.long()) { if (n < 0) { n = -n; r.long(); } for (let i = 0; i < n; i++) meta[r.str()] = r.str(); }
  const sync = r.fixed(16);
  const schema = JSON.parse(meta["avro.schema"]);
  const codec = meta["avro.codec"] ?? "null";
  if (!["null", "deflate"].includes(codec)) throw new Error(`Codec “${codec}” isn't supported here (only null and deflate).`);
  const { inflateSync } = await import("fflate");
  const rows: any[] = [];
  let total = 0;
  while (r.p < buf.length && rows.length < max) {
    const count = r.long();
    const size = r.long();
    let block = r.fixed(size);
    if (codec === "deflate") block = inflateSync(block);
    const br = new R(block);
    const named: Record<string, any> = {};
    for (let i = 0; i < count && rows.length < max; i++) rows.push(read(br, schema, named));
    total += count;
    const s = r.fixed(16);
    if (!s.every((x, i) => x === sync[i])) throw new Error("Sync marker mismatch: the file may be corrupt.");
  }
  return { schema, codec, rows, total, meta };
}

export default function Avro() {
  const [res, setRes] = useState<Awaited<ReturnType<typeof decode>> | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  async function load(f: File[]) {
    setErr("");
    try {
      setRes(await decode(new Uint8Array(await f[0].arrayBuffer()), 5000));
      setName(`${f[0].name} · ${formatBytes(f[0].size)}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  const cols = res?.schema.fields?.map((f: { name: string }) => f.name) ?? ["value"];
  const rows = res?.rows.map((o) => (res.schema.fields ? cols.map((c: string) => o[c]) : [o])) ?? [];
  return (
    <div className="space-y-4">
      <FileDrop onFiles={load} accept=".avro"><p className="text-sm font-medium">{name || "Drop an .avro (object container) file"}</p></FileDrop>
      {err && <Status kind="error">{err}</Status>}
      {res && (
        <>
          <p className="text-sm text-muted">Record <b className="font-mono text-fg">{res.schema.name ?? res.schema.type}</b> · codec {res.codec} · showing {res.rows.length.toLocaleString()} records</p>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <Pane title="Schema" actions={<CopyButton text={JSON.stringify(res.schema, null, 2)} />} bodyClassName="max-h-[520px] overflow-auto"><CodeEditor value={JSON.stringify(res.schema, null, 2)} readOnly lang="json" minHeight="0" /></Pane>
            <div className="space-y-2">
              <DataTable columns={cols} rows={rows} height={480} />
              <div className="flex justify-end"><CopyButton text={JSON.stringify(res.rows.slice(0, 1000), null, 2)} label="Copy first 1,000 as JSON" /></div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
