"use client";

import { useMemo, useState } from "react";
import { base64ToBytes } from "@/lib/bytes";
import { usePref } from "@/lib/storage";
import { CodeEditor, CopyButton, FileDrop, Pane, Segmented, Select, Status, TextArea } from "@/components/ui/kit";

/* eslint-disable @typescript-eslint/no-explicit-any */

const PROTO = `syntax = "proto3";
package shop;

message Order {
  string id = 1;
  Customer customer = 2;
  repeated Item items = 3;
  Status status = 4;
  double total = 5;
  map<string, string> meta = 6;
}

message Customer {
  string name = 1;
  string email = 2;
}

message Item {
  string sku = 1;
  int32 qty = 2;
}

enum Status {
  PENDING = 0;
  PAID = 1;
  SHIPPED = 2;
}`;
// Encoded Order message (hex)
const HEX = "0a056f72645f3112160a03416461120f616461406578616d706c652e636f6d1a090a054b422d303110021a090a054d532d303210012001290000000000404540320e0a076368616e6e656c1203776562";

interface Field { name: string; type: string; num: number; repeated: boolean; map?: [string, string] }
interface Msg { name: string; fields: Field[] }

function parseProto(src: string) {
  const s = src.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const msgs: Record<string, Msg> = {};
  const enums: Record<string, Record<number, string>> = {};
  const walk = (body: string, prefix: string) => {
    const re = /\b(message|enum)\s+(\w+)\s*\{/g;
    let m: RegExpExecArray | null;
    const consumed: [number, number][] = [];
    while ((m = re.exec(body))) {
      let depth = 1;
      let i = re.lastIndex;
      while (i < body.length && depth) {
        if (body[i] === "{") depth++;
        else if (body[i] === "}") depth--;
        i++;
      }
      const inner = body.slice(re.lastIndex, i - 1);
      const full = prefix ? `${prefix}.${m[2]}` : m[2];
      if (m[1] === "enum") {
        enums[full] = Object.fromEntries([...inner.matchAll(/(\w+)\s*=\s*(-?\d+)/g)].map((x) => [Number(x[2]), x[1]]));
      } else {
        walk(inner, full);
        let flat = inner;
        // remove nested blocks
        flat = flat.replace(/\b(message|enum|oneof)\s+\w+\s*\{[^{}]*\}/g, (mm) => (mm.startsWith("oneof") ? mm.replace(/^oneof\s+\w+\s*\{|\}$/g, "") : ""));
        const fields: Field[] = [];
        for (const f of flat.matchAll(/(repeated\s+|optional\s+)?(map\s*<\s*(\w+)\s*,\s*([\w.]+)\s*>|[\w.]+)\s+(\w+)\s*=\s*(\d+)/g)) {
          fields.push({ name: f[5], type: f[3] ? "map" : f[2], num: Number(f[6]), repeated: !!f[1]?.startsWith("repeated") || !!f[3], map: f[3] ? [f[3], f[4]] : undefined });
        }
        msgs[full] = { name: full, fields };
      }
      consumed.push([m.index, i]);
      re.lastIndex = i;
    }
  };
  walk(s, "");
  return { msgs, enums };
}

class Reader {
  pos = 0;
  constructor(public b: Uint8Array, public end = b.length) {}
  varint(): bigint {
    let r = 0n;
    let shift = 0n;
    for (;;) {
      if (this.pos >= this.end) throw new Error("Truncated varint");
      const byte = this.b[this.pos++];
      r |= BigInt(byte & 0x7f) << shift;
      if (!(byte & 0x80)) return r;
      shift += 7n;
      if (shift > 70n) throw new Error("Varint too long");
    }
  }
  bytes(n: number) {
    if (this.pos + n > this.end) throw new Error("Truncated field");
    const out = this.b.subarray(this.pos, this.pos + n);
    this.pos += n;
    return out;
  }
}

const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const zigzag = (n: bigint) => (n >> 1n) ^ -(n & 1n);
const num = (n: bigint) => (n <= BigInt(Number.MAX_SAFE_INTEGER) && n >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(n) : n.toString());

function looksText(b: Uint8Array) {
  if (!b.length) return true;
  try {
    const s = new TextDecoder("utf-8", { fatal: true }).decode(b);
    return !/[\u0000-\u0008\u000e-\u001f]/.test(s);
  } catch {
    return false;
  }
}

function decodeRaw(b: Uint8Array, depth = 0): any {
  const r = new Reader(b);
  const out: Record<string, any[]> = {};
  while (r.pos < r.end) {
    const key = r.varint();
    const field = Number(key >> 3n);
    const wt = Number(key & 7n);
    if (field === 0) throw new Error("Field number 0 is invalid");
    let v: any;
    if (wt === 0) v = num(r.varint());
    else if (wt === 1) { const x = r.bytes(8); v = { fixed64: dv(x).getBigUint64(0, true).toString(), double: dv(x).getFloat64(0, true) }; }
    else if (wt === 5) { const x = r.bytes(4); v = { fixed32: dv(x).getUint32(0, true), float: dv(x).getFloat32(0, true) }; }
    else if (wt === 2) {
      const len = Number(r.varint());
      const x = r.bytes(len);
      let nested: any = undefined;
      if (depth < 20 && x.length && !looksText(x)) {
        try { nested = decodeRaw(x, depth + 1); } catch {}
      } else if (depth < 20 && x.length > 1 && looksText(x)) {
        try { const n2 = decodeRaw(x, depth + 1); if (Object.keys(n2).length && !/^[\x20-\x7e]+$/.test(new TextDecoder().decode(x))) nested = n2; } catch {}
      }
      v = nested ?? (looksText(x) ? new TextDecoder().decode(x) : { bytes_hex: Array.from(x, (c) => c.toString(16).padStart(2, "0")).join("") });
    } else throw new Error(`Unsupported wire type ${wt} at byte ${r.pos}`);
    (out[field] ??= []).push(v);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length === 1 ? v[0] : v]));
}

function decodeTyped(b: Uint8Array, msg: Msg, schema: ReturnType<typeof parseProto>, pkg: string): any {
  const r = new Reader(b);
  const out: Record<string, any> = {};
  const resolve = (t: string) => schema.msgs[t] ? t : schema.msgs[`${msg.name.split(".").slice(0, -1).join(".")}.${t}`] ? `${msg.name.split(".").slice(0, -1).join(".")}.${t}` : schema.msgs[`${msg.name}.${t}`] ? `${msg.name}.${t}` : t.replace(`${pkg}.`, "");
  const scalar = (rd: Reader, type: string, wt: number): any => {
    if (wt === 0) {
      const v = rd.varint();
      if (type === "bool") return v !== 0n;
      if (type === "sint32" || type === "sint64") return num(zigzag(v));
      if (type === "int32") return Number(BigInt.asIntN(32, v));
      if (type === "int64") return num(BigInt.asIntN(64, v));
      const en = schema.enums[resolve(type)] ?? schema.enums[type];
      if (en) return en[Number(v)] ?? Number(v);
      return num(v);
    }
    if (wt === 1) { const x = dv(rd.bytes(8)); return type === "double" ? x.getFloat64(0, true) : type === "sfixed64" ? x.getBigInt64(0, true).toString() : x.getBigUint64(0, true).toString(); }
    if (wt === 5) { const x = dv(rd.bytes(4)); return type === "float" ? x.getFloat32(0, true) : type === "sfixed32" ? x.getInt32(0, true) : x.getUint32(0, true); }
    throw new Error("bad wire type");
  };
  while (r.pos < r.end) {
    const key = r.varint();
    const fnum = Number(key >> 3n);
    const wt = Number(key & 7n);
    const f = msg.fields.find((x) => x.num === fnum);
    if (!f) {
      // unknown field: skip but keep raw
      if (wt === 2) { const len = Number(r.varint()); (out[`#${fnum}`] ??= []).push(decodeRaw(r.bytes(len))); }
      else if (wt === 0) out[`#${fnum}`] = num(r.varint());
      else if (wt === 1) r.bytes(8);
      else if (wt === 5) r.bytes(4);
      continue;
    }
    let v: any;
    if (wt === 2) {
      const len = Number(r.varint());
      const x = r.bytes(len);
      if (f.type === "string") v = new TextDecoder().decode(x);
      else if (f.type === "bytes") v = btoa(String.fromCharCode(...x));
      else if (f.type === "map") {
        const entry = decodeRaw(x);
        const keyV = entry["1"];
        let valV = entry["2"];
        const vt = resolve(f.map![1]);
        if (schema.msgs[vt] && typeof valV === "object") valV = decodeTyped(x.subarray(x.indexOf(0x12) + 2), schema.msgs[vt], schema, pkg);
        out[f.name] = { ...(out[f.name] ?? {}), [String(keyV)]: valV };
        continue;
      } else if (schema.msgs[resolve(f.type)]) v = decodeTyped(x, schema.msgs[resolve(f.type)], schema, pkg);
      else {
        // packed repeated scalars
        const sub = new Reader(x);
        const wt2 = ["double", "fixed64", "sfixed64"].includes(f.type) ? 1 : ["float", "fixed32", "sfixed32"].includes(f.type) ? 5 : 0;
        const arr: any[] = [];
        while (sub.pos < sub.end) arr.push(scalar(sub, f.type, wt2));
        v = arr;
      }
    } else v = scalar(r, f.type, wt);
    if (f.repeated) out[f.name] = [...(out[f.name] ?? []), ...(Array.isArray(v) && wt === 2 && !schema.msgs[resolve(f.type)] && f.type !== "string" && f.type !== "bytes" ? v : [v])];
    else out[f.name] = v;
  }
  return out;
}

function toBytes(input: string, enc: string): Uint8Array {
  const s = input.trim();
  if (enc === "hex") {
    const h = s.replace(/0x/g, "").replace(/[^0-9a-f]/gi, "");
    if (h.length % 2) throw new Error("Hex input has an odd number of digits.");
    return new Uint8Array(h.match(/../g)?.map((x) => parseInt(x, 16)) ?? []);
  }
  return base64ToBytes(s);
}

export default function Protobuf() {
  const [proto, setProto] = usePref("pb:proto", PROTO);
  const [data, setData] = usePref("pb:data", HEX);
  const [enc, setEnc] = useState<"hex" | "base64">("hex");
  const [useSchema, setUseSchema] = useState<"schema" | "raw">("schema");
  const schema = useMemo(() => {
    try { return parseProto(proto); } catch { return { msgs: {}, enums: {} }; }
  }, [proto]);
  const names = Object.keys(schema.msgs);
  const [msgName, setMsgName] = useState("");
  const chosen = msgName && schema.msgs[msgName] ? msgName : names[0];
  const pkg = proto.match(/package\s+([\w.]+)/)?.[1] ?? "";

  const res = useMemo(() => {
    try {
      const b = toBytes(data, enc);
      const out = useSchema === "schema" && chosen ? decodeTyped(b, schema.msgs[chosen], schema, pkg) : decodeRaw(b);
      return { json: JSON.stringify(out, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2), size: b.length };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [data, enc, useSchema, chosen, schema, pkg]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={useSchema} onChange={setUseSchema} options={[["schema", "Decode with .proto"], ["raw", "Raw decode (no schema)"]]} />
        <Segmented value={enc} onChange={setEnc} options={[["hex", "Hex"], ["base64", "Base64"]]} />
        {useSchema === "schema" && names.length > 0 && <Select label="Message type" value={chosen} onChange={setMsgName} options={names.map((n) => [n, n] as [string, string])} />}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {useSchema === "schema" && (
          <Pane title=".proto schema" bodyClassName="h-[460px] overflow-auto">
            <CodeEditor value={proto} onChange={setProto} lang="java" minHeight="460px" />
          </Pane>
        )}
        <div className="space-y-3">
          <Pane title={`Encoded message (${enc})`}>
            <TextArea value={data} onChange={(e) => setData(e.target.value)} rows={12} className="break-all" />
          </Pane>
          <FileDrop
            onFiles={async (f) => {
              const b = new Uint8Array(await f[0].arrayBuffer());
              setEnc("hex");
              setData(Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""));
            }}
            className="!p-4"
          >
            <p className="text-[13px] font-medium">…or drop a binary .pb / .bin file</p>
          </FileDrop>
        </div>
        <Pane title="Decoded JSON" actions={res.json && <CopyButton text={res.json} />} bodyClassName="h-[460px] overflow-auto" className={useSchema === "raw" ? "lg:col-span-2" : ""}>
          {res.json ? <CodeEditor value={res.json} readOnly lang="json" minHeight="460px" /> : <div className="p-3"><Status kind="error">{res.error}</Status></div>}
        </Pane>
      </div>
      {res.size !== undefined && <p className="text-xs text-faint">{res.size} bytes decoded. Raw mode shows field numbers; nested messages are detected heuristically.</p>}
    </div>
  );
}
