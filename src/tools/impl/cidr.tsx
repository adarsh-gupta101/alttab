"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import type { ToolProps } from "..";
import { bits, classify, fmtIp, fmtV4, fmtV6, maskOf, parseCidr, parseIp, rangeToCidrs } from "@/lib/ip";
import { CopyButton, NumberInput, Pane, Segmented, Status, TextArea, TextInput } from "@/components/ui/kit";

type Mode = "calc" | "range" | "split" | "check";

export default function Cidr({ preset }: ToolProps) {
  const [mode, setMode] = useState<Mode>((preset?.mode as Mode) ?? "calc");
  return (
    <div className="space-y-4">
      <Segmented value={mode} onChange={setMode} options={[["calc", "CIDR → range"], ["range", "Range → CIDR"], ["split", "Subnet splitter"], ["check", "Contains IP?"]]} />
      {mode === "calc" && <Calc />}
      {mode === "range" && <Range />}
      {mode === "split" && <Split />}
      {mode === "check" && <Check />}
    </div>
  );
}

function Row({ k, v, mono = true }: { k: string; v: string; mono?: boolean }) {
  return <tr className="border-b border-border last:border-0"><td className="w-44 px-3.5 py-2 text-muted">{k}</td><td className={clsx("px-3 py-2 break-all", mono && "font-mono")}>{v}</td><td className="w-10 pr-2"><CopyButton text={v} label="" /></td></tr>;
}

function Calc() {
  const [input, setInput] = useState("10.42.0.0/20");
  const c = useMemo(() => parseCidr(input), [input]);
  if (!c) return <><TextInput value={input} onChange={(e) => setInput(e.target.value)} className="!h-11 w-full font-mono !text-lg" /><Status kind="error">Enter an address with a prefix, e.g. 192.168.1.0/24 or 2001:db8::/48</Status></>;
  const { ip, prefix } = c;
  const B = bits(ip.v);
  const mask = maskOf(prefix, ip.v);
  const net = ip.n & mask;
  const last = net | (((1n << BigInt(B)) - 1n) ^ mask);
  const total = 1n << BigInt(B - prefix);
  const usable = ip.v === 4 ? (prefix >= 31 ? total : total - 2n) : total;
  const f = (n: bigint) => (ip.v === 4 ? fmtV4(n) : fmtV6(n));
  const binary = ip.v === 4 ? ip.n.toString(2).padStart(32, "0") : "";
  const misaligned = ip.n !== net;
  return (
    <div className="space-y-4">
      <TextInput value={input} onChange={(e) => setInput(e.target.value)} className="!h-11 w-full font-mono !text-lg" />
      <div className="flex flex-wrap gap-1">{(ip.v === 4 ? [8, 16, 20, 22, 24, 26, 28, 30, 32] : [32, 48, 56, 64, 96, 128]).map((p) => <button key={p} onClick={() => setInput(`${fmtIp(ip)}/${p}`)} className={clsx("rounded-md border px-2 py-0.5 font-mono text-[11.5px]", p === prefix ? "border-accent bg-accent text-white" : "border-border text-muted hover:border-accent")}>/{p}</button>)}</div>
      {misaligned && <Status kind="info">{fmtIp(ip)} isn&apos;t the network address for /{prefix}; the network is {f(net)}/{prefix}.</Status>}
      <Pane title={`IPv${ip.v} network`}>
        <table className="w-full text-[13px]"><tbody>
          <Row k="Network" v={`${f(net)}/${prefix}`} />
          {ip.v === 4 && <Row k="Netmask" v={fmtV4(mask)} />}
          {ip.v === 4 && <Row k="Wildcard (ACL)" v={fmtV4(mask ^ 0xffffffffn)} />}
          <Row k={ip.v === 4 ? "Broadcast" : "Last address"} v={f(last)} />
          <Row k="First usable" v={f(ip.v === 4 && prefix < 31 ? net + 1n : net)} />
          <Row k="Last usable" v={f(ip.v === 4 && prefix < 31 ? last - 1n : last)} />
          <Row k="Total addresses" v={total.toLocaleString()} mono={false} />
          <Row k="Usable hosts" v={usable.toLocaleString()} mono={false} />
          <Row k="Type" v={classify({ v: ip.v, n: net })} mono={false} />
          {ip.v === 6 && prefix <= 64 && <Row k="/64 subnets" v={(1n << BigInt(64 - prefix)).toLocaleString()} mono={false} />}
          {ip.v === 4 && <Row k="Reverse DNS zone" v={`${fmtV4(net).split(".").slice(0, Math.max(1, Math.floor(prefix / 8))).reverse().join(".")}.in-addr.arpa`} />}
        </tbody></table>
      </Pane>
      {ip.v === 4 && (
        <Pane title="Bits">
          <div className="flex flex-wrap gap-0.5 p-3.5 font-mono text-[12px]">
            {binary.split("").map((b, i) => <span key={i} className={clsx("flex h-6 w-5 items-center justify-center rounded-sm", i < prefix ? "bg-accent text-white" : "bg-surface-3 text-muted", i % 8 === 7 && i < 31 && "mr-2")}>{b}</span>)}
          </div>
          <p className="px-3.5 pb-3 text-[11.5px] text-faint">Indigo = network bits ({prefix}), grey = host bits ({32 - prefix}).</p>
        </Pane>
      )}
    </div>
  );
}

function Range() {
  const [a, setA] = useState("192.168.1.10");
  const [b, setB] = useState("192.168.1.200");
  const r = useMemo(() => {
    const x = parseIp(a), y = parseIp(b);
    if (!x || !y) return { err: "Enter two IPv4 or two IPv6 addresses" };
    if (x.v !== y.v) return { err: "Both addresses must be the same IP version" };
    const [s, e] = x.n <= y.n ? [x.n, y.n] : [y.n, x.n];
    return { list: rangeToCidrs(s, e, x.v), count: e - s + 1n };
  }, [a, b]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2"><TextInput value={a} onChange={(e) => setA(e.target.value)} className="w-64 font-mono" placeholder="Start" /><span className="text-faint">→</span><TextInput value={b} onChange={(e) => setB(e.target.value)} className="w-64 font-mono" placeholder="End" /></div>
      {"err" in r ? <Status kind="error">{r.err}</Status> : (
        <Pane title={`${r.list!.length} CIDR block${r.list!.length > 1 ? "s" : ""} covering ${r.count!.toLocaleString()} addresses`} actions={<CopyButton text={r.list!.join("\n")} />}>
          <ul className="max-h-[480px] divide-y divide-border overflow-auto font-mono text-[13px]">{r.list!.map((c) => <li key={c} className="px-3.5 py-1.5">{c}</li>)}</ul>
        </Pane>
      )}
    </div>
  );
}

function Split() {
  const [input, setInput] = useState("10.0.0.0/16");
  const [newPrefix, setNewPrefix] = useState(20);
  const c = parseCidr(input);
  const list = useMemo(() => {
    if (!c || newPrefix < c.prefix || newPrefix > bits(c.ip.v)) return null;
    const mask = maskOf(c.prefix, c.ip.v);
    const net = c.ip.n & mask;
    const n = 1n << BigInt(newPrefix - c.prefix);
    const step = 1n << BigInt(bits(c.ip.v) - newPrefix);
    const f = (x: bigint) => (c.ip.v === 4 ? fmtV4(x) : fmtV6(x));
    return { total: n, rows: Array.from({ length: Number(n > 1024n ? 1024n : n) }, (_, i) => { const s = net + BigInt(i) * step; return [`${f(s)}/${newPrefix}`, f(s), f(s + step - 1n), c.ip.v === 4 && newPrefix < 31 ? (step - 2n).toLocaleString() : step.toLocaleString()]; }) };
  }, [c, newPrefix]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3"><TextInput value={input} onChange={(e) => setInput(e.target.value)} className="w-64 font-mono" /><NumberInput label="Split into /" value={newPrefix} onChange={setNewPrefix} min={0} max={128} /></div>
      {!list ? <Status kind="error">The new prefix must be between the network prefix and {c ? bits(c.ip.v) : 32}.</Status> : (
        <Pane title={`${list.total.toLocaleString()} subnets${list.total > 1024n ? " (showing first 1024)" : ""}`} actions={<CopyButton text={list.rows.map((r) => r[0]).join("\n")} />}>
          <div className="max-h-[520px] overflow-auto"><table className="w-full text-[12.5px]"><thead className="sticky top-0 bg-surface-2 text-left text-muted"><tr><th className="px-3.5 py-1.5">Subnet</th><th className="px-3">First</th><th className="px-3">Last</th><th className="px-3 text-right">Usable hosts</th></tr></thead><tbody className="font-mono">{list.rows.map((r) => <tr key={r[0]} className="border-t border-border"><td className="px-3.5 py-1">{r[0]}</td><td className="px-3">{r[1]}</td><td className="px-3">{r[2]}</td><td className="px-3 text-right">{r[3]}</td></tr>)}</tbody></table></div>
        </Pane>
      )}
    </div>
  );
}

function Check() {
  const [cidrs, setCidrs] = useState("10.0.0.0/8\n172.16.0.0/12\n192.168.0.0/16\n2001:db8::/32");
  const [ips, setIps] = useState("10.1.2.3\n8.8.8.8\n192.168.50.7\n2001:db8::1");
  const rows = useMemo(() => {
    const nets = cidrs.split(/[\s,]+/).filter(Boolean).map((s) => ({ s, c: parseCidr(s) })).filter((x) => x.c);
    return ips.split(/[\s,]+/).filter(Boolean).map((s) => {
      const ip = parseIp(s);
      if (!ip) return { s, err: true, hits: [] as string[] };
      return { s, err: false, hits: nets.filter(({ c }) => c!.ip.v === ip.v && (ip.n & maskOf(c!.prefix, ip.v)) === (c!.ip.n & maskOf(c!.prefix, ip.v))).map((x) => x.s), type: classify(ip) };
    });
  }, [cidrs, ips]);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Pane title="Networks (CIDR)"><TextArea value={cidrs} onChange={(e) => setCidrs(e.target.value)} rows={10} /></Pane>
      <Pane title="IP addresses"><TextArea value={ips} onChange={(e) => setIps(e.target.value)} rows={10} /></Pane>
      <Pane title="Result"><ul className="divide-y divide-border text-[12.5px]">{rows.map((r, i) => <li key={i} className="px-3.5 py-2"><div className="flex justify-between font-mono"><span>{r.s}</span><span className={r.err ? "text-bad" : r.hits.length ? "text-ok" : "text-faint"}>{r.err ? "invalid" : r.hits.length ? "✓ in" : "✗ not in"}</span></div>{r.hits.length > 0 && <div className="font-mono text-[11px] text-muted">{r.hits.join(", ")}</div>}{"type" in r && <div className="text-[11px] text-faint">{r.type}</div>}</li>)}</ul></Pane>
    </div>
  );
}
