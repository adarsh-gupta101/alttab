"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import type { ToolProps } from "..";
import { edge } from "@/lib/edge";
import { Button, CopyButton, NumberInput, Pane, Segmented, Status, TextArea, TextInput, Toggle } from "@/components/ui/kit";

type Fmt = "colon" | "hyphen" | "dot" | "bare";
const fmt = (hex: string, f: Fmt, upper: boolean) => {
  const h = upper ? hex.toUpperCase() : hex.toLowerCase();
  return f === "colon" ? h.replace(/(..)(?=.)/g, "$1:") : f === "hyphen" ? h.replace(/(..)(?=.)/g, "$1-") : f === "dot" ? h.replace(/(....)(?=.)/g, "$1.") : h;
};

export default function Mac({ preset }: ToolProps) {
  const [mode, setMode] = useState<"lookup" | "gen">((preset?.mode as "lookup" | "gen") ?? "lookup");
  return (
    <div className="space-y-4">
      <Segmented value={mode} onChange={setMode} options={[["lookup", "Lookup & convert"], ["gen", "Generate"]]} />
      {mode === "lookup" ? <Lookup /> : <Gen />}
    </div>
  );
}

function Lookup() {
  const [input, setInput] = useState("3C:22:FB:12:34:56");
  const [vendor, setVendor] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const hex = input.replace(/[^0-9a-f]/gi, "");
  const valid = hex.length === 12;
  const first = valid ? parseInt(hex.slice(0, 2), 16) : 0;
  const lookup = async () => {
    setBusy(true); setErr(""); setVendor(undefined);
    try { setVendor((await edge<{ vendor: string | null }>(`mac?mac=${hex.slice(0, 6)}`)).vendor); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  useEffect(() => { if (hex.length >= 6) lookup(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const eui64 = valid ? (() => { const b = hex.match(/../g)!.map((x) => parseInt(x, 16)); b[0] ^= 0x02; const e = [...b.slice(0, 3), 0xff, 0xfe, ...b.slice(3)]; return `fe80::${[0, 2, 4, 6].map((i) => ((e[i] << 8) | e[i + 1]).toString(16)).join(":")}`; })() : "";
  return (
    <div className="space-y-4">
      <form onSubmit={(e) => { e.preventDefault(); lookup(); }} className="flex gap-2">
        <TextInput value={input} onChange={(e) => setInput(e.target.value)} className="!h-11 flex-1 font-mono !text-lg" placeholder="00:1A:2B:3C:4D:5E, 001a.2b3c.4d5e or 001A2B" />
        <Button variant="primary" type="submit" disabled={busy || hex.length < 6}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Look up vendor"}</Button>
      </form>
      {err && <Status kind="error">{err}</Status>}
      {vendor !== undefined && <div className="rounded-2xl border border-border bg-surface p-5 shadow-card"><div className="text-[12px] text-faint">Vendor for OUI {fmt(hex.slice(0, 6), "colon", true)}</div><div className="mt-1 text-2xl font-semibold">{vendor ?? (first & 0x02 ? "Locally administered (randomised / private address)" : "Not found in the IEEE registry")}</div></div>}
      {valid ? (
        <Pane title="Formats & properties">
          <table className="w-full text-[13px]"><tbody>
            {([["Colon (Linux, macOS)", fmt(hex, "colon", false)], ["Hyphen (Windows)", fmt(hex, "hyphen", true)], ["Dot (Cisco)", fmt(hex, "dot", false)], ["Bare", fmt(hex, "bare", true)], ["Decimal", BigInt("0x" + hex).toString()], ["IPv6 link-local (EUI-64)", eui64],
              ["Unicast / multicast", first & 1 ? "Multicast (group address)" : "Unicast"], ["Administration", first & 2 ? "Locally administered (often a randomised private MAC)" : "Universally administered (assigned by the IEEE)"], ["Broadcast", hex.toLowerCase() === "ffffffffffff" ? "Yes" : "No"]] as [string, string][]).map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-56 px-3.5 py-2 text-muted">{k}</td><td className="px-3 py-2 font-mono">{v}</td><td className="w-10 pr-2"><CopyButton text={v} label="" /></td></tr>)}
          </tbody></table>
        </Pane>
      ) : hex.length >= 6 ? <Status kind="info">Enter all 12 hex digits for format conversion; the vendor lookup only needs the first 6.</Status> : null}
    </div>
  );
}

function Gen() {
  const [count, setCount] = useState(10);
  const [f, setF] = useState<Fmt>("colon");
  const [upper, setUpper] = useState(true);
  const [local, setLocal] = useState(true);
  const [prefix, setPrefix] = useState("");
  const [seed, setSeed] = useState(0);
  const list = useMemo(() => {
    void seed;
    const p = prefix.replace(/[^0-9a-f]/gi, "").slice(0, 10);
    return Array.from({ length: Math.min(1000, Math.max(1, count)) }, () => {
      const b = crypto.getRandomValues(new Uint8Array(6));
      let hex = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
      if (p) hex = p + hex.slice(p.length);
      else { let f0 = parseInt(hex.slice(0, 2), 16) & 0xfe; f0 = local ? f0 | 0x02 : f0 & 0xfd; hex = f0.toString(16).padStart(2, "0") + hex.slice(2); }
      return fmt(hex, f, upper);
    });
  }, [count, f, upper, local, prefix, seed]);
  const text = list.join("\n");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-3">
        <NumberInput label="Count" value={count} onChange={setCount} min={1} max={1000} />
        <Segmented value={f} onChange={setF} size="sm" options={[["colon", "aa:bb"], ["hyphen", "AA-BB"], ["dot", "aabb.ccdd"], ["bare", "aabbcc"]]} />
        <Toggle checked={upper} onChange={setUpper} label="Uppercase" />
        <Toggle checked={local} onChange={setLocal} label="Locally administered (safe for VMs/tests)" />
        <TextInput value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Vendor prefix (e.g. 52:54:00 for QEMU)" className="w-72 font-mono" />
        <Button size="sm" onClick={() => setSeed(seed + 1)}><RefreshCw className="h-3.5 w-3.5" /> Regenerate</Button>
      </div>
      <Pane title={`${list.length} MAC addresses`} actions={<CopyButton text={text} />}><TextArea value={text} readOnly rows={14} /></Pane>
      <p className="text-xs text-faint">Unicast addresses (multicast bit cleared). With “locally administered” the 2nd bit is set, so they can&apos;t collide with real hardware.</p>
    </div>
  );
}
