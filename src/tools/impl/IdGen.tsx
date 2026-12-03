"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { v1 as uuidv1, v4 as uuidv4, v7 as uuidv7, validate as uuidValidate, version as uuidVersion } from "uuid";
import type { ToolProps } from "..";
import { Button, CopyButton, DownloadButton, NumberInput, Pane, Select, TextInput, Toggle, Toolbar } from "@/components/ui/kit";

type Kind = "uuid4" | "uuid7" | "uuid1" | "guid" | "ulid" | "nanoid" | "cuid" | "snowflake" | "objectid";

const KINDS: [Kind, string][] = [
  ["uuid4", "UUID v4 (random)"], ["uuid7", "UUID v7 (time-ordered)"], ["uuid1", "UUID v1 (timestamp)"], ["guid", "GUID (.NET style)"],
  ["ulid", "ULID"], ["nanoid", "NanoID"], ["cuid", "CUID2-style"], ["snowflake", "Snowflake ID"], ["objectid", "MongoDB ObjectId"],
];

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const NANO_DEFAULT = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";
const TWITTER_EPOCH = 1288834974657n;

function rand(n: number) {
  return crypto.getRandomValues(new Uint8Array(n));
}

function ulid(now = Date.now()) {
  let t = "";
  let ts = now;
  for (let i = 0; i < 10; i++) {
    t = CROCKFORD[ts % 32] + t;
    ts = Math.floor(ts / 32);
  }
  const r = rand(16);
  let s = "";
  for (let i = 0; i < 16; i++) s += CROCKFORD[r[i] % 32];
  return t + s;
}
function decodeUlidTime(id: string) {
  let ts = 0;
  for (const c of id.slice(0, 10).toUpperCase()) {
    const v = CROCKFORD.indexOf(c);
    if (v < 0) return null;
    ts = ts * 32 + v;
  }
  return ts;
}

function nanoid(size: number, alphabet: string) {
  const mask = (2 << Math.log2(alphabet.length - 1)) - 1;
  const step = Math.ceil((1.6 * mask * size) / alphabet.length);
  let id = "";
  while (true) {
    const bytes = rand(step);
    for (let i = 0; i < step; i++) {
      const c = alphabet[bytes[i] & mask];
      if (c) {
        id += c;
        if (id.length === size) return id;
      }
    }
  }
}

function cuid() {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const r = rand(24);
  let s = letters[r[0] % 26];
  for (let i = 1; i < 24; i++) s += (r[i] % 36).toString(36);
  return s;
}

let seq = 0n;
function snowflake(worker: number) {
  seq = (seq + 1n) & 4095n;
  return (((BigInt(Date.now()) - TWITTER_EPOCH) << 22n) | (BigInt(worker & 1023) << 12n) | seq).toString();
}

let oidCounter = Math.floor(Math.random() * 0xffffff);
const oidRandom = Array.from(rand(5), (b) => b.toString(16).padStart(2, "0")).join("");
function objectId() {
  oidCounter = (oidCounter + 1) % 0xffffff;
  return Math.floor(Date.now() / 1000).toString(16).padStart(8, "0") + oidRandom + oidCounter.toString(16).padStart(6, "0");
}

export default function IdGen({ preset }: ToolProps) {
  const [kind, setKind] = useState<Kind>((preset?.kind as Kind) ?? "uuid4");
  const [count, setCount] = useState(10);
  const [upper, setUpper] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [braces, setBraces] = useState(kind === "guid");
  const [size, setSize] = useState(21);
  const [alphabet, setAlphabet] = useState(NANO_DEFAULT);
  const [worker, setWorker] = useState(1);
  const [ids, setIds] = useState<string[]>([]);

  const make = useCallback((): string => {
    switch (kind) {
      case "uuid1": return uuidv1();
      case "uuid7": return uuidv7();
      case "ulid": return ulid();
      case "nanoid": return nanoid(Math.max(2, Math.min(size || 21, 128)), alphabet || NANO_DEFAULT);
      case "cuid": return cuid();
      case "snowflake": return snowflake(worker);
      case "objectid": return objectId();
      default: return uuidv4();
    }
  }, [kind, size, alphabet, worker]);

  const generate = useCallback(() => {
    const n = Math.max(1, Math.min(count || 1, 5000));
    const isUuid = kind.startsWith("uuid") || kind === "guid";
    setIds(
      Array.from({ length: n }, () => {
        let id = make();
        if (isUuid && !hyphens) id = id.replace(/-/g, "");
        if (upper || kind === "guid") id = id.toUpperCase();
        if (kind === "guid" && braces) id = `{${id}}`;
        return id;
      }),
    );
  }, [count, make, kind, hyphens, upper, braces]);

  useEffect(generate, [generate]);

  const text = ids.join("\n");
  const isUuid = kind.startsWith("uuid") || kind === "guid";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div>
        <Toolbar>
          <Select value={kind} onChange={setKind} options={KINDS} />
          <NumberInput label="How many" value={count} onChange={setCount} min={1} max={5000} />
          {isUuid && <Toggle checked={hyphens} onChange={setHyphens} label="Hyphens" />}
          {isUuid && kind !== "guid" && <Toggle checked={upper} onChange={setUpper} label="Uppercase" />}
          {kind === "guid" && <Toggle checked={braces} onChange={setBraces} label="Braces" />}
          {kind === "nanoid" && <NumberInput label="Length" value={size} onChange={setSize} min={2} max={128} />}
          {kind === "snowflake" && <NumberInput label="Worker ID" value={worker} onChange={setWorker} min={0} max={1023} />}
          <Button variant="primary" onClick={generate} className="ml-auto">
            <RefreshCw className="h-3.5 w-3.5" /> Generate
          </Button>
        </Toolbar>
        {kind === "nanoid" && (
          <div className="mb-3 flex items-center gap-2">
            <span className="text-[12px] font-medium text-muted">Alphabet</span>
            <TextInput value={alphabet} onChange={(e) => setAlphabet(e.target.value)} className="flex-1 font-mono" />
          </div>
        )}
        <Pane title={`${ids.length} ${KINDS.find((k) => k[0] === kind)?.[1]}`} actions={<><CopyButton text={text} label="Copy all" /><DownloadButton data={text} filename={`${kind}.txt`} /></>}>
          <ul className="max-h-[460px] divide-y divide-border overflow-auto">
            {ids.map((id, i) => (
              <li key={i} className="group flex items-center justify-between gap-2 px-3.5 py-1.5 hover:bg-surface-2">
                <code className="font-mono text-[13px] break-all">{id}</code>
                <span className="opacity-0 group-hover:opacity-100">
                  <CopyButton text={id} label="" />
                </span>
              </li>
            ))}
          </ul>
        </Pane>
      </div>
      <Inspector />
    </div>
  );
}

function Inspector() {
  const [v, setV] = useState("");
  const info = useMemo(() => inspect(v.trim()), [v]);
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold">Inspect an ID</h3>
      <TextInput value={v} onChange={(e) => setV(e.target.value)} placeholder="Paste a UUID, ULID, Snowflake or ObjectId" className="w-full font-mono" />
      {v.trim() && (
        <Pane title={info.type} className="mt-3">
          <table className="w-full text-[13px]">
            <tbody>
              {info.rows.map(([k, val]) => (
                <tr key={k} className="border-b border-border last:border-0">
                  <td className="w-36 px-3.5 py-2 text-muted">{k}</td>
                  <td className="px-3.5 py-2 font-mono text-[12.5px] break-all">{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Pane>
      )}
      <p className="mt-3 text-xs leading-relaxed text-faint">IDs are generated with crypto.getRandomValues in your browser. Nothing is sent anywhere.</p>
    </div>
  );
}

function inspect(id: string): { type: string; rows: [string, string][] } {
  const clean = id.replace(/[{}]/g, "");
  if (uuidValidate(clean)) {
    const ver = uuidVersion(clean);
    const rows: [string, string][] = [["Version", `v${ver}`], ["Variant", "RFC 9562"]];
    const hex = clean.replace(/-/g, "");
    if (ver === 7) {
      const ms = parseInt(hex.slice(0, 12), 16);
      rows.push(["Timestamp", new Date(ms).toISOString()], ["Local time", new Date(ms).toLocaleString()]);
    } else if (ver === 1) {
      const t = BigInt("0x" + hex.slice(13, 16) + hex.slice(8, 12) + hex.slice(0, 8));
      const ms = Number((t - 122192928000000000n) / 10000n);
      rows.push(["Timestamp", new Date(ms).toISOString()], ["Node", hex.slice(20).match(/../g)!.join(":")]);
    }
    return { type: "UUID", rows };
  }
  if (/^[0-9A-HJKMNP-TV-Z]{26}$/i.test(id)) {
    const ms = decodeUlidTime(id)!;
    return { type: "ULID", rows: [["Timestamp", new Date(ms).toISOString()], ["Local time", new Date(ms).toLocaleString()], ["Randomness", id.slice(10)]] };
  }
  if (/^[0-9a-f]{24}$/i.test(id)) {
    const s = parseInt(id.slice(0, 8), 16);
    return { type: "MongoDB ObjectId", rows: [["Created", new Date(s * 1000).toISOString()], ["Random", id.slice(8, 18)], ["Counter", String(parseInt(id.slice(18), 16))]] };
  }
  if (/^\d{15,20}$/.test(id)) {
    const n = BigInt(id);
    const ms = Number((n >> 22n) + TWITTER_EPOCH);
    return {
      type: "Snowflake (Twitter epoch)",
      rows: [["Timestamp", new Date(ms).toISOString()], ["Worker", String((n >> 12n) & 1023n)], ["Sequence", String(n & 4095n)], ["Discord time", new Date(Number((n >> 22n) + 1420070400000n)).toISOString()]],
    };
  }
  return { type: "Unknown format", rows: [["Length", String(id.length)], ["Characters", /^[0-9a-f-]+$/i.test(id) ? "hex" : "mixed"]] };
}
