"use client";

import { useMemo, useState } from "react";
import type { ToolProps } from "..";
import { classify, fmtV4, fmtV6, fmtV6Full, groupsV6, parseIp } from "@/lib/ip";
import { CopyButton, Pane, Status, TextInput } from "@/components/ui/kit";

/** Accepts dotted, IPv6, decimal integer, hex (0x…) or binary forms. */
function parseAny(s: string) {
  const t = s.trim();
  const ip = parseIp(t);
  if (ip) return ip;
  let n: bigint | null = null;
  if (/^\d+$/.test(t)) n = BigInt(t);
  else if (/^0x[0-9a-f]+$/i.test(t)) n = BigInt(t);
  else if (/^[01]{32}$|^([01]{8}\.){3}[01]{8}$/.test(t)) n = BigInt("0b" + t.replace(/\./g, ""));
  else if (/^([0-9a-f]{2}\.){3}[0-9a-f]{2}$/i.test(t)) n = BigInt("0x" + t.replace(/\./g, ""));
  if (n === null) return null;
  return n <= 0xffffffffn ? { v: 4 as const, n } : n < 1n << 128n ? { v: 6 as const, n } : null;
}

export default function IpConv({ preset }: ToolProps) {
  const [input, setInput] = useState(preset?.mode === "v6" ? "2001:db8:0:0:0:ff00:42:8329" : "192.168.1.42");
  const ip = useMemo(() => parseAny(input), [input]);
  const rows: [string, string][] = useMemo(() => {
    if (!ip) return [];
    if (ip.v === 4) {
      const n = ip.n;
      const oct = fmtV4(n).split(".").map(Number);
      return [
        ["Dotted decimal", fmtV4(n)],
        ["Decimal (integer)", n.toString()],
        ["Hexadecimal", "0x" + n.toString(16).toUpperCase().padStart(8, "0")],
        ["Dotted hex", oct.map((o) => o.toString(16).padStart(2, "0")).join(".")],
        ["Binary", oct.map((o) => o.toString(2).padStart(8, "0")).join(".")],
        ["Octal (dotted)", oct.map((o) => "0" + o.toString(8)).join(".")],
        ["IPv4-mapped IPv6", `::ffff:${fmtV4(n)}`],
        ["IPv4-mapped IPv6 (hex)", fmtV6((0xffffn << 32n) | n)],
        ["6to4 prefix", `2002:${(n >> 16n).toString(16).padStart(4, "0")}:${(n & 0xffffn).toString(16).padStart(4, "0")}::/48`],
        ["Reverse DNS (PTR)", `${oct.slice().reverse().join(".")}.in-addr.arpa`],
        ["URL form", `http://${n.toString()}/`],
        ["Type", classify(ip)],
        ["Class (legacy)", oct[0] < 128 ? "A" : oct[0] < 192 ? "B" : oct[0] < 224 ? "C" : oct[0] < 240 ? "D (multicast)" : "E (reserved)"],
      ];
    }
    const n = ip.n;
    const full = fmtV6Full(n);
    const g = groupsV6(n);
    const mapped = n >> 32n === 0xffffn;
    return [
      ["Compressed (RFC 5952)", fmtV6(n)],
      ["Expanded", full],
      ["Decimal (integer)", n.toString()],
      ["Hexadecimal", "0x" + n.toString(16).padStart(32, "0")],
      ["Binary", g.map((x) => x.toString(2).padStart(16, "0")).join(":")],
      ["Network prefix (/64)", `${fmtV6((n >> 64n) << 64n)}/64`],
      ["Interface ID", g.slice(4).map((x) => x.toString(16).padStart(4, "0")).join(":")],
      ["Reverse DNS (PTR)", full.replace(/:/g, "").split("").reverse().join(".") + ".ip6.arpa"],
      ["URL form", `http://[${fmtV6(n)}]/`],
      ...(mapped ? [["Embedded IPv4", fmtV4(n & 0xffffffffn)] as [string, string]] : []),
      ...(g[0] === 0x2002 ? [["6to4 embedded IPv4", fmtV4((BigInt(g[1]) << 16n) | BigInt(g[2]))] as [string, string]] : []),
      ...((g[4] & 0x0200) && g[5] >> 8 === 0xff && (g[6] & 0xff00) === 0xfe00 ? [["EUI-64 MAC", [g[4] >> 8 ^ 0x02, g[4] & 0xff, g[5] & 0xff, g[6] & 0xff, g[7] >> 8, g[7] & 0xff].map((x) => x.toString(16).padStart(2, "0")).join(":")] as [string, string]] : []),
      ["Type", classify(ip)],
    ];
  }, [ip]);
  return (
    <div className="space-y-4">
      <TextInput value={input} onChange={(e) => setInput(e.target.value)} className="!h-12 w-full font-mono !text-lg" placeholder="192.168.1.1 · 3232235777 · 0xC0A80101 · 2001:db8::1" />
      <div className="flex flex-wrap gap-1.5">{["192.168.1.42", "3232235777", "0x08080808", "::1", "2001:db8::ff00:42:8329", "::ffff:10.0.0.1", "fe80::21a:2bff:fe3c:4d5e"].map((x) => <button key={x} onClick={() => setInput(x)} className="rounded-md border border-border px-2 py-0.5 font-mono text-[11.5px] text-muted hover:border-accent hover:text-accent">{x}</button>)}</div>
      {!ip ? <Status kind="error">Not a valid IPv4/IPv6 address or integer.</Status> : (
        <Pane title={`IPv${ip.v}`}>
          <table className="w-full text-[13px]"><tbody>{rows.map(([k, v]) => <tr key={k} className="border-b border-border last:border-0"><td className="w-52 px-3.5 py-2 text-muted">{k}</td><td className="px-3 py-2 font-mono break-all">{v}</td><td className="w-10 pr-2"><CopyButton text={v} label="" /></td></tr>)}</tbody></table>
        </Pane>
      )}
    </div>
  );
}
